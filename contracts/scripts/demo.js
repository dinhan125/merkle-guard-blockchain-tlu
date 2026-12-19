const { ethers, network } = require("hardhat");
const deployRegistry = require("./deploy");
const { DataIntegrityRegistry: contractAddress } = require("../../frontend/src/contracts/contract-address.json");

async function main() {
  const provider = ethers.provider;
  const { chainId } = await provider.getNetwork();
  const client = await provider.send("web3_clientVersion", []);
  if (
    network.name !== "localhost" ||
    new URL(network.config.url).hostname !== "127.0.0.1" ||
    chainId !== 31337n ||
    !/hardhat/i.test(client)
  ) {
    throw new Error("The demo requires a local Hardhat node on chain 31337.");
  }

  const wallet = process.env.MERKLEGUARD_DEMO_WALLET;
  if (wallet && (!ethers.isAddress(wallet) || wallet.toLowerCase() === ethers.ZeroAddress)) {
    throw new Error("Enter a valid public MetaMask wallet address.");
  }

  const registry = (await provider.getCode(contractAddress)) === "0x"
    ? await deployRegistry()
    : await ethers.getContractAt("DataIntegrityRegistry", contractAddress);
  const name = "bang_diem_k65.csv";
  const datasetId = ethers.id(name);
  if ((await registry.getVersionCount(datasetId)) === 0n) {
    const root = "0x7435da1b4e57d0e38073aeceea78e3e0cf19212ccb2a6c60a74ef81d66973456";
    await (await registry.anchorRoot(datasetId, root, name, 3, 4096)).wait();
  }
  console.log("Demo record available:", name);

  if (wallet) {
    const balance = await provider.getBalance(wallet);
    if (balance < ethers.parseEther("0.01")) {
      const [funder] = await ethers.getSigners();
      await (await funder.sendTransaction({ to: wallet, value: ethers.parseEther("1") - balance })).wait();
    }
    console.log("Local wallet balance:", ethers.formatEther(await provider.getBalance(wallet)), "test ETH");
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
