"""
Core Cryptography & Merkle Tree Engine.
Phụ trách: Module 1 (Đỗ Đình An)
"""

from .chunker import (
    DEFAULT_CHUNK_SIZE,
    DataChunk,
    blocks_from_directory,
    blocks_from_files,
    chunk_bytes,
    chunk_file,
    chunk_stream,
)
from .differ import DiffReport, TamperedBlockInfo, diff_files, diff_merkle_trees, diff_trees
from .hasher import (
    HASH_BYTE_LENGTH,
    INTERNAL_PREFIX,
    LEAF_PREFIX,
    from_hex,
    hash_internal,
    hash_leaf,
    normalize_hex_hash,
    short_hash,
    to_hex,
)
from .merkle_tree import LeafMetadata, MerkleNode, MerkleTree, ProofStep

__all__ = [
    "DEFAULT_CHUNK_SIZE",
    "HASH_BYTE_LENGTH",
    "LEAF_PREFIX",
    "INTERNAL_PREFIX",
    "DataChunk",
    "LeafMetadata",
    "MerkleNode",
    "MerkleTree",
    "ProofStep",
    "TamperedBlockInfo",
    "DiffReport",
    "hash_leaf",
    "hash_internal",
    "to_hex",
    "from_hex",
    "normalize_hex_hash",
    "short_hash",
    "chunk_bytes",
    "chunk_stream",
    "chunk_file",
    "blocks_from_files",
    "blocks_from_directory",
    "diff_trees",
    "diff_merkle_trees",
    "diff_files",
]
