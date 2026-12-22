"""Écriture d'un fichier glTF binaire (.glb) minimal depuis numpy : un maillage (ou plusieurs) par fichier.

Attributs : POSITION, NORMAL, COLOR_0 (RGBA u8 normalisé), TEXCOORD_0 facultatif ; indices u16/u32.
Repère : celui de three.js (y vers le haut, la Bouille regarde vers +z). Pas de matière (le site fournit la sienne).
"""
import json, struct
import numpy as np


def write_glb(path, meshes, quantize=False):
    """meshes : liste de dict(name, position (n,3), normal (n,3), color (n,4) 0..1, index (m,3), uv (n,2) facultatif)."""
    bin_parts = []
    offset = 0
    views, accessors, gl_meshes, nodes = [], [], [], []

    def add(arr, target, comp, typ, norm=False, minmax=False):
        nonlocal offset
        data = arr.tobytes()
        pad = (-len(data)) % 4
        views.append({'buffer': 0, 'byteOffset': offset, 'byteLength': len(data), 'target': target})
        bin_parts.append(data + b'\0' * pad)
        offset += len(data) + pad
        acc = {'bufferView': len(views) - 1, 'componentType': comp, 'count': int(arr.shape[0]), 'type': typ}
        if norm:
            acc['normalized'] = True
        if minmax:
            acc['min'] = [float(v) for v in arr.min(axis=0)]
            acc['max'] = [float(v) for v in arr.max(axis=0)]
        accessors.append(acc)
        return len(accessors) - 1

    for m in meshes:
        pos = np.ascontiguousarray(m['position'], np.float32)
        attrs = {'POSITION': add(pos, 34962, 5126, 'VEC3', minmax=True)}
        if m.get('normal') is not None and quantize:
            # Normales sur 8 bits (KHR_mesh_quantization) : 4 octets au lieu de 12, invisible à l'œil
            n = np.asarray(m['normal'], np.float64)
            n = np.round(n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9) * 127).astype(np.int8)
            attrs['NORMAL'] = add(np.ascontiguousarray(np.hstack([n, np.zeros((len(n), 1), np.int8)])), 34962, 5120, 'VEC3', norm=True)
            views[-1]['byteStride'] = 4
        elif m.get('normal') is not None:
            n = np.asarray(m['normal'], np.float32)
            n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
            attrs['NORMAL'] = add(np.ascontiguousarray(n, np.float32), 34962, 5126, 'VEC3')
        if m.get('color') is not None:
            c = np.clip(np.round(np.asarray(m['color']) * 255), 0, 255).astype(np.uint8)
            attrs['COLOR_0'] = add(np.ascontiguousarray(c), 34962, 5121, 'VEC4', norm=True)
        if m.get('uv') is not None:
            attrs['TEXCOORD_0'] = add(np.ascontiguousarray(m['uv'], np.float32), 34962, 5126, 'VEC2')
        idx = np.asarray(m['index']).reshape(-1)
        idx = idx.astype(np.uint16) if pos.shape[0] < 65536 else idx.astype(np.uint32)
        ia = add(np.ascontiguousarray(idx).reshape(-1, 1), 34963, 5123 if idx.dtype == np.uint16 else 5125, 'SCALAR')
        accessors[ia]['count'] = int(idx.size)
        gl_meshes.append({'name': m['name'], 'primitives': [{'attributes': attrs, 'indices': ia}]})
        nodes.append({'name': m['name'], 'mesh': len(gl_meshes) - 1})

    blob = b''.join(bin_parts)
    gltf = {
        'asset': {'version': '2.0', 'generator': 'DrawingTogether tools/meshy'},
        'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': gl_meshes,
        'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}],
    }
    if quantize:
        gltf['extensionsUsed'] = gltf['extensionsRequired'] = ['KHR_mesh_quantization']
    js = json.dumps(gltf, separators=(',', ':')).encode()
    js += b' ' * ((-len(js)) % 4)
    total = 12 + 8 + len(js) + 8 + len(blob)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
        f.write(struct.pack('<II', len(blob), 0x004E4942) + blob)


def vertex_normals(V, F):
    n = np.zeros_like(V, dtype=np.float64)
    fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    for k in range(3):
        np.add.at(n, F[:, k], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
