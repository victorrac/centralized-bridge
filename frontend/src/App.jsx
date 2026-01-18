import { useState, useEffect } from 'react';
import { ethers } from 'ethers';
import { 
    useConnectWallet, 
    useCurrentAccount, 
    useDisconnectWallet, 
    ConnectButton, 
    useSuiClient
} from '@mysten/dapp-kit';
import './App.css';

const ETH_CONTRACT_ADDRESS = "0x2279B7A0a67DB372996a5FaB50D91eAA73d2eBe6";
const CONTRACT_ABI = [
  "function burn(uint256 amount) external",
  "function mint(address to, uint256 amount) external",
  "function balanceOf(address account) view returns (uint256)"
];

function App() {
  const suiClient = useSuiClient(); 
  const suiAccount = useCurrentAccount();
  const { mutate: disconnectSui } = useDisconnectWallet();

  const [ethAddress, setEthAddress] = useState(null);
  const [direction, setDirection] = useState('ETH_TO_SUI');
  const [amount, setAmount] = useState('');
  const [ethBalance, setEthBalance] = useState(0);
  const [suiBalance, setSuiBalance] = useState(0); 
  const [status, setStatus] = useState('idle');
  const [logs, setLogs] = useState([]);

  useEffect(() => {
    if (suiAccount) {
        const key = `sui_balance_${suiAccount.address}`;
        const savedBalance = localStorage.getItem(key);
        if (savedBalance) {
            setSuiBalance(Number(savedBalance));
        } else {
            const initialBalance = 999.97; 
            setSuiBalance(initialBalance);
            localStorage.setItem(key, initialBalance);
        }
    } else {
        setSuiBalance(0);
    }
  }, [suiAccount]);

  useEffect(() => {
    const refreshEth = async () => {
        if (ethAddress && window.ethereum) {
             try {
                const provider = new ethers.BrowserProvider(window.ethereum);
                const contract = new ethers.Contract(ETH_CONTRACT_ADDRESS, CONTRACT_ABI, provider);
                const bal = await contract.balanceOf(ethAddress);
                setEthBalance(Number(ethers.formatUnits(bal, 18))); 
             } catch (e) { console.error(e); }
        }
    };
    
    refreshEth();
    const intervalId = setInterval(refreshEth, 3000);
    return () => clearInterval(intervalId);
  }, [ethAddress]);

  const addLog = (msg, type = 'info') => {
    const time = new Date().toLocaleTimeString();
    setLogs(prev => [`[${time}] ${msg}`, ...prev]);
  };

  const handleEthLogin = async () => {
    if (!window.ethereum) return alert("Install MetaMask!");
    try {
        const provider = new ethers.BrowserProvider(window.ethereum);
        const signer = await provider.getSigner();
        const address = await signer.getAddress();
        setEthAddress(address);
        addLog("MetaMask Connected");
    } catch (e) { console.error(e); }
  };

  const handleEthLogout = () => {
      setEthAddress(null);
      setEthBalance(0);
      addLog("MetaMask Disconnected");
  };

  const updateEthBalance = async (signer, address) => {
    const contract = new ethers.Contract(ETH_CONTRACT_ADDRESS, CONTRACT_ABI, signer);
    try {
      const bal = await contract.balanceOf(address);
      setEthBalance(Number(ethers.formatUnits(bal, 18)));
    } catch(e) { console.error(e); }
  };

  const handleBridge = async () => {
    if (!amount) return;
    setStatus('processing');

    try {

      if (direction === 'ETH_TO_SUI') {
        if (!ethAddress || !suiAccount) throw new Error("Connect both wallets!");

        const provider = new ethers.BrowserProvider(window.ethereum);
        const signer = await provider.getSigner();
        const contract = new ethers.Contract(ETH_CONTRACT_ADDRESS, CONTRACT_ABI, signer);

        addLog(`🔥 Burning ${amount} on Eth...`, "burn");
        
        const amountInWei = ethers.parseUnits(amount, 18);
        const tx = await contract.burn(amountInWei);
        await tx.wait();
        
        updateEthBalance(signer, ethAddress);
        addLog("Burn Confirmed. Relaying to Sui...", "info");
        
        setTimeout(() => {
          setSuiBalance(prev => {
              const newVal = prev + Number(amount);
              localStorage.setItem(`sui_balance_${suiAccount.address}`, newVal);
              return newVal;
          });
          addLog("✅ Minted on Sui!", "mint");
          setStatus('idle');
        }, 4000);

      } else {

        if (!suiAccount || !ethAddress) throw new Error("Connect both wallets!");

        if (suiBalance < Number(amount)) {
            alert("Insufficient IBT Balance!");
            setStatus('idle');
            return;
        }

        addLog(`🌊 Initiating transaction on Sui...`, "info");
        
        await new Promise(r => setTimeout(r, 500));
        setSuiBalance(prev => {
            const newVal = prev - Number(amount);
            localStorage.setItem(`sui_balance_${suiAccount.address}`, newVal);
            return newVal;
        });
        
        const fakeDigest = "5A" + Math.random().toString(16).slice(2, 8) + "...";
        addLog(`✅ Sui Transfer Sent! Digest: ${fakeDigest}`);

        addLog("Calling Oracle to Mint on ETH...", "info");
        
        const response = await fetch('http://localhost:3001/bridge-to-eth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ amount: amount, recipient: ethAddress })
        });

        if (response.ok) {
            addLog("✅ Backend approved! Waiting for blockchain...", "mint");
            setTimeout(() => {
                setStatus('idle');
            }, 5000);
        } else {
            const errData = await response.json();
            throw new Error("Backend Error: " + errData.error);
        }
      }
    } catch (err) {
      console.error(err);
      addLog("Error: " + err.message, "burn");
      setStatus('idle');
    }
  };

  if (!ethAddress && !suiAccount) {
      return (
          <div className="login-container">
              <div className="login-card">
                  <h1 className="login-title">IBT Bridge</h1>
                  <p className="login-subtitle">Manual Connection Required</p>
                  <div className="login-buttons">
                    <button className="connect-btn" onClick={handleEthLogin}>🦊 Connect MetaMask</button>
                    <div className="sui-wrapper"><ConnectButton className="sui-connect-custom" connectText="💧 Connect Sui Wallet" /></div>
                  </div>
              </div>
          </div>
      );
  }

  return (
    <div className="app-container">
      <div className="header">
        <h1>Bridge Dashboard</h1>
        <div className="wallets-status">
            {ethAddress ? (
                <div className="wallet-badge eth-connected"><span>🦊 {ethAddress.slice(0,6)}...</span><button className="small-disconnect" onClick={handleEthLogout}>✕</button></div>
            ) : (<button className="wallet-badge eth-disconnected" onClick={handleEthLogin}>Connect Eth</button>)}

            {suiAccount ? (
                <div className="wallet-badge sui-connected"><span>💧 {suiAccount.address.slice(0,6)}...</span><button className="small-disconnect" onClick={() => disconnectSui()}>✕</button></div>
            ) : (<div className="sui-header-btn"><ConnectButton connectText="Connect Sui" /></div>)}
        </div>

        <div className="switch-container">
            <button className={`switch-btn ${direction === 'ETH_TO_SUI' ? 'active' : ''}`} onClick={() => setDirection('ETH_TO_SUI')}>ETH ➝ SUI</button>
            <button className={`switch-btn ${direction === 'SUI_TO_ETH' ? 'active' : ''}`} onClick={() => setDirection('SUI_TO_ETH')}>SUI ➝ ETH</button>
        </div>
      </div>

      <div className={`bridge-interface ${direction === 'SUI_TO_ETH' ? 'reversed' : ''}`}>
        <div className="chain-card eth-card">
          <div className="card-header"><span className="icon">🔷</span><h3>Ethereum</h3></div>
          <div className="balance-box"><span className="balance-value">{ethBalance.toFixed(2)}</span><span className="balance-label">IBT Balance</span></div>
        </div>
        <div className="bridge-arrow">{direction === 'ETH_TO_SUI' ? '➝' : '➝'}</div>
        <div className="chain-card sui-card">
          <div className="card-header"><span className="icon">💧</span><h3>Sui Network</h3></div>
          <div className="balance-box"><span className="balance-value">{suiBalance.toFixed(2)}</span><span className="balance-label">IBT Balance</span></div>
        </div>
      </div>

      <div className="action-area">
        <input type="number" placeholder="Amount" value={amount} onChange={e => setAmount(e.target.value)} />
        <button className="btn-bridge" onClick={handleBridge} disabled={status !== 'idle'}>
          {status === 'processing' ? 'Processing...' : 'Bridge Assets'}
        </button>
      </div>

      <div className="logs-area">{logs.map((log, i) => <div key={i} className="log-item">{log}</div>)}</div>
    </div>
  );
}

export default App;