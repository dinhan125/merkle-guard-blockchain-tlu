"""
Định nghĩa Pydantic Schemas cho REST API.
Khớp định dạng JSON tại Mục 3.3 README.md và chia sẻ dùng chung cho các Module.
"""

from typing import List, Optional
from pydantic import BaseModel, Field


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


# --- Module 1: Khởi tạo Cây Merkle & Trực quan hóa đường dẫn Sibling Path ---


class LeafNodeSchema(BaseModel):
    index: int
    label: str
    hash: str
    shortHash: str
    offsetStart: Optional[int] = None
    offsetEnd: Optional[int] = None
    size: Optional[int] = None


class TreeNodeSchema(BaseModel):
    id: str
    level: int
    index: int
    hash: str
    shortHash: str
    leftIndex: Optional[int] = None
    rightIndex: Optional[int] = None
    promoted: bool = False
    label: Optional[str] = None
    offsetStart: Optional[int] = None
    offsetEnd: Optional[int] = None
    size: Optional[int] = None


class MerkleTreeResponseSchema(BaseModel):
    algorithm: str = "SHA-256"
    mode: str
    datasetName: str
    merkleRoot: str
    leafCount: int
    height: int
    chunkSize: Optional[int] = None
    totalSize: int = 0
    visualTruncated: bool = False
    leaves: List[LeafNodeSchema]
    levels: List[List[TreeNodeSchema]]


class BuildTextBlocksRequest(BaseModel):
    blocks: List[str] = Field(..., min_length=1, description="Danh sách chuỗi văn bản UTF-8 làm các khối dữ liệu")
    labels: Optional[List[str]] = Field(default=None, description="Nhãn tùy chọn cho từng khối")
    datasetName: str = Field(default="text-blocks", description="Tên tập dữ liệu")


class ProofComputationStepSchema(BaseModel):
    step: Optional[int] = None
    level: int
    action: str  # "hash_internal" | "promote"
    siblingNodeId: Optional[str] = None
    siblingIndex: Optional[int] = None
    siblingHash: Optional[str] = None
    isLeft: Optional[bool] = None
    leftHash: str
    rightHash: Optional[str] = None
    parentNodeId: str
    parentHash: str


class ProofTraceSchema(BaseModel):
    selectedNodeId: str
    activeNodeIds: List[str]
    siblingNodeIds: List[str]
    promotedNodeIds: List[str]
    steps: List[ProofComputationStepSchema]


class MerkleProofWithTraceSchema(MerkleProofSchema):
    trace: ProofTraceSchema


class ProofFromLeavesRequest(BaseModel):
    leafHashes: List[str] = Field(..., min_length=1, description="Danh sách mã băm SHA-256 của toàn bộ tầng lá")
    leafIndex: int = Field(..., ge=0, description="Chỉ số nút lá cần trích xuất bằng chứng")
    labels: Optional[List[str]] = Field(default=None, description="Danh sách nhãn tương ứng tầng lá")


# --- Module 3: Giám Định Toàn Vẹn Tệp & Xuất/Kiểm Tra Bằng Chứng Merkle Proof ---


class ChunkAuditItemSchema(BaseModel):
    index: int
    label: str
    status: str  # "valid" | "modified" | "missing" | "added"
    offsetStart: Optional[int] = None
    offsetEnd: Optional[int] = None
    size: Optional[int] = None
    expectedHash: str
    actualHash: str


class FileAuditResponseSchema(BaseModel):
    algorithm: str = "SHA-256"
    originalFileName: str
    suspectFileName: str
    chunkSize: int
    isIntact: bool
    expectedRoot: str
    actualRoot: str
    expectedLeafCount: int
    actualLeafCount: int
    intactCount: int
    tamperedCount: int
    nodesCompared: int
    chunks: List[ChunkAuditItemSchema]


class ProofVerificationStepSchema(BaseModel):
    step: int
    currentHash: str
    siblingHash: str
    isLeft: bool
    nextHash: str


class VerifyProofResponseSchema(BaseModel):
    algorithm: str = "SHA-256"
    isValid: bool
    leafMatchesProof: bool
    rootMatchesExpected: bool
    leafIndex: int
    leafLabel: str
    computedLeafHash: str
    proofLeafHash: str
    computedRoot: str
    expectedRoot: str
    proofRoot: str
    steps: List[ProofVerificationStepSchema]
