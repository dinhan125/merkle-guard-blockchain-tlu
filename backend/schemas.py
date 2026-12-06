"""
Định nghĩa Pydantic Schemas cho REST API.
Phụ trách: Thành viên 3 — Khớp định dạng JSON tại Mục 3.3 README.md.
"""

from typing import List
from pydantic import BaseModel


class ProofStepSchema(BaseModel):
    siblingHash: str
    isLeft: bool


class MerkleProofSchema(BaseModel):
    algorithm: str = "SHA-256"
    leafIndex: int
    leafLabel: str
    leafHash: str
    merkleRoot: str
    proof: List[ProofStepSchema]
