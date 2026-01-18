const ethers = require('ethers');
const { exec } = require('child_process');
const http = require('http');
const ETH_RPC_URL = "http://127.0.0.1:8545";
const ETH_CONTRACT_ADDRESS = "0x2279B7A0a67DB372996a5FaB50D91eAA73d2eBe6";
const ETH_PRIVATE_KEY = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";
const SUI_PACKAGE_ID = "0x41be61df23aedaa65772a92740120c504d2a09d694802f80e3619034c4fa101c";
const SUI_TREASURY_ID = "0xe114b4bf5f67f6a59fbafb7bee0ddea29f301534a99a69faa46e11bb02ca7661";
const SUI_MODULE_NAME = "ibt";
const SUI_ADMIN_ADDRESS = "0x958810c1ed84d8c33b03b60df91b2527e815085e17da380569d8f7d4329622ff";

const CONTRACT_ABI = [
    "function mint(address to, uint256 amount) external",
    "function burn(uint256 amount) external",
    "function balanceOf(address account) view returns (uint256)",
    "event BridgeBurn(address indexed user, uint256 amount)"
];

async function main() {
    console.log("TWO-WAY BRIDGE STARTED");

    const provider = new ethers.JsonRpcProvider(ETH_RPC_URL);
    const signer = new ethers.Wallet(ETH_PRIVATE_KEY, provider);
    const ethContract = new ethers.Contract(ETH_CONTRACT_ADDRESS, CONTRACT_ABI, signer);

    console.log(`Listening on ETH Contract: ${ETH_CONTRACT_ADDRESS}`);

    ethContract.on("BridgeBurn", (user, amount) => {
        console.log(`\n🔥 [ETH -> SUI] Burn Detected: ${amount} from ${user}`);
        mintOnSui(amount.toString());
    });

    startHttpServer(ethContract);
}

function mintOnSui(amount) {
    console.log(`   Minting ${amount} IBT on Sui...`);
    const command = `sui client call --package ${SUI_PACKAGE_ID} --module ${SUI_MODULE_NAME} --function mint --args ${SUI_TREASURY_ID} ${amount} ${SUI_ADMIN_ADDRESS} --gas-budget 100000000`;

    exec(command, (error, stdout, stderr) => {
        if (error) {
            console.error(`   ❌ Sui Mint Error: ${error.message}`);
        } else {
            console.log(`   ✅ SUI MINT SUCCESS!`);
        }
    });
}

function startHttpServer(ethContract) {
    const server = http.createServer((req, res) => {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

        if (req.method === 'OPTIONS') {
            res.writeHead(200); res.end(); return;
        }

        if (req.method === 'POST' && req.url === '/bridge-to-eth') {
            let body = '';
            req.on('data', chunk => { body += chunk.toString(); });
            req.on('end', async () => {
                try {
                    const data = JSON.parse(body);
                    console.log(`\n🌊 [SUI -> ETH] Request received! Amount: ${data.amount}`);
                    console.log(`   🚀 Minting ${data.amount} IBT to ${data.recipient}...`);
                    
                    const amountInWei = ethers.parseUnits(data.amount.toString(), 18);

                    const tx = await ethContract.mint(data.recipient, amountInWei);
                    console.log(`   ⏳ Transaction sent: ${tx.hash}`);

                    await tx.wait();

                    console.log(`   ✅ ETH MINT CONFIRMED!`);
                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(JSON.stringify({ success: true, hash: tx.hash }));
                } catch (e) {
                    console.error("   ❌ Eth Mint Error:", e);
                    res.writeHead(500);
                    res.end(JSON.stringify({ error: e.message }));
                }
            });
        } else {
            res.writeHead(404); res.end();
        }
    });

    server.listen(3001, () => {
        console.log("🌐 Bridge API listening on port 3001");
    });
}

main().catch(console.error);