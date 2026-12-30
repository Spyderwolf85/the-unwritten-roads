#!/usr/bin/env python3
"""Offline package and GLB checks for a Spyder-Net web prototype."""
import argparse
import base64
import binascii
import json
import re
import struct
import sys
from pathlib import Path, PurePosixPath
from zipfile import BadZipFile, ZipFile


def glb_info(data):
    if len(data) < 28:
        raise ValueError("GLB header is incomplete")
    signature, version, total, size, kind = struct.unpack_from("<4sIIII", data)
    if (signature, version, total, kind) != (b"glTF", 2, len(data), 0x4E4F534A):
        raise ValueError("Invalid GLB v2 header")
    if size % 4 or 20 + size > len(data):
        raise ValueError("Invalid GLB JSON length")
    doc = json.loads(data[20:20 + size])
    start = 20 + size
    if start == len(data):
        return doc, b""
    if start + 8 > len(data):
        raise ValueError("Invalid GLB binary header")
    binary_size, kind = struct.unpack_from("<II", data, start)
    if kind != 0x004E4942 or start + 8 + binary_size != len(data):
        raise ValueError("Invalid GLB binary length")
    return doc, data[start + 8:]


def image_size(data):
    if data.startswith(b"\x89PNG\r\n\x1a\n") and len(data) >= 24:
        return struct.unpack_from(">II", data, 16)
    if data.startswith(b"\xff\xd8"):
        start = 2
        frames = {0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf}
        while start + 4 <= len(data) and data[start] == 0xff:
            marker = data[start + 1]
            if marker == 0xff:
                start += 1
                continue
            count = int.from_bytes(data[start + 2:start + 4], "big")
            if marker == 0xda or count < 2 or start + count + 2 > len(data):
                break
            if marker in frames and count >= 7:
                height, width = struct.unpack_from(">HH", data, start + 5)
                return width, height
            start += 2 + count
    raise ValueError("Texture is not a supported PNG or JPEG")


def validate(path, manifest):
    errors = []
    report = {}
    with ZipFile(path) as archive:
        files = [entry.filename for entry in archive.infolist() if not entry.is_dir()]
        if len(files) != len(set(files)):
            raise ValueError("Archive has duplicate file paths")
        for name in files:
            part = PurePosixPath(name)
            if part.is_absolute() or ".." in part.parts or "\\" in name:
                raise ValueError(f"Unsafe archive path: {name}")
        damaged = archive.testzip()
        if damaged:
            raise ValueError(f"ZIP integrity check failed for {damaged}")
        prefix = manifest.get("folder", "").strip("/")
        prefix = prefix + "/" if prefix else ""
        for name in manifest["required_files"]:
            if prefix + name not in files:
                errors.append(f"Missing {name}")
        asset = manifest["model"]
        if prefix + asset not in files:
            return report, errors + [f"Missing {asset}"]
        data = archive.read(prefix + asset)
        report["model_bytes"] = len(data)
        limits = manifest.get("limits", {})
        if len(data) > limits.get("model_bytes", len(data)):
            errors.append(f"Model exceeds {limits['model_bytes']} bytes")
        doc, binary = glb_info(data)
        triangles = 0
        for mesh in doc.get("meshes", []):
            for part in mesh["primitives"]:
                if part.get("mode", 4) != 4:
                    errors.append("Triangle count requires TRIANGLES primitives")
                    continue
                accessor = part.get("indices", part["attributes"]["POSITION"])
                count = doc["accessors"][accessor]["count"]
                if count % 3:
                    errors.append("Triangle index count is not divisible by three")
                triangles += count // 3
        report["triangles"] = triangles
        if not 0 < triangles <= limits.get("triangles", triangles):
            errors.append(f"Triangle count outside budget: {triangles}")
        clips = {clip["name"] for clip in doc.get("animations", [])}
        report["clips"] = sorted(clips)
        missing = set(manifest.get("clips", [])) - clips
        if missing:
            errors.append("Missing clips: " + ", ".join(sorted(missing)))
        report["skin_joints"] = max((len(skin["joints"]) for skin in doc.get("skins", [])), default=0)
        if manifest.get("require_skin") and not report["skin_joints"]:
            errors.append("Model has no skin joints")
        report["textures"] = {}
        for idx, image in enumerate(doc.get("images", [])):
            name = image.get("name", f"image {idx}")
            if "bufferView" not in image:
                errors.append(f"{name} is not embedded in the GLB")
                continue
            view = doc["bufferViews"][image["bufferView"]]
            offset = view.get("byteOffset", 0)
            end = offset + view["byteLength"]
            if view.get("buffer", 0) != 0 or not 0 <= offset < end <= len(binary):
                errors.append(f"Invalid texture data for {name}")
                continue
            try:
                width, height = image_size(binary[offset:end])
                report["textures"][name] = [width, height]
                if not 0 < min(width, height) <= max(width, height) <= limits.get("texture_edge", max(width, height)):
                    errors.append(f"{name} exceeds texture budget")
            except ValueError as error:
                errors.append(f"{name}: {error}")
        standalone = manifest.get("standalone")
        if standalone and prefix + standalone in files:
            content = archive.read(prefix + standalone)
            embedded = re.search(rb"data:model/gltf-binary;base64,([A-Za-z0-9+/]+={0,2})", content)
            if not embedded or base64.b64decode(embedded[1], validate=True) != data:
                errors.append(f"{standalone} does not embed the packaged GLB byte for byte")
        elif standalone:
            errors.append(f"Missing {standalone}")
    return report, errors


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("zip", type=Path)
    parser.add_argument("manifest", type=Path)
    options = parser.parse_args()
    try:
        manifest = json.loads(options.manifest.read_text())
        report, errors = validate(options.zip, manifest)
    except (OSError, BadZipFile, ValueError, KeyError, IndexError, TypeError, binascii.Error) as error:
        report, errors = {}, [str(error)]
    print(json.dumps({"passed": not errors, **report, "errors": errors}, indent=2))
    return bool(errors)


if __name__ == "__main__":
    sys.exit(main())
