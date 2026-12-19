const fs = require("fs");
const path = require("path");
const hre = require("hardhat");

async function deployRegistry() {
  const Registry = await hre.ethers.getContractFactory("DataIntegrityRegistry");
  const registry = await Registry.deploy();
  await registry.waitForDeployment();

  const contractAddress = await registry.getAddress();
  console.log("DataIntegrityRegistry deployed to:", contractAddress);

  // Tự động xuất địa chỉ contract và ABI sang thư mục frontend/src/contracts
  const frontendContractsDir = path.join(__dirname, "..", "..", "frontend", "src", "contracts");
  fs.mkdirSync(frontendContractsDir, { recursive: true });

  fs.writeFileSync(
    path.join(frontendContractsDir, "contract-address.json"),
    JSON.stringify({ DataIntegrityRegistry: contractAddress }, null, 2)
  );

  const artifact = await hre.artifacts.readArtifact("DataIntegrityRegistry");
  fs.writeFileSync(
    path.join(frontendContractsDir, "DataIntegrityRegistry.json"),
    JSON.stringify(artifact, null, 2)
  );

  console.log("Đã xuất ABI và contract-address.json sang frontend/src/contracts/");
  return registry;
}

module.exports = deployRegistry;

if (require.main === module) {
  deployRegistry().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
