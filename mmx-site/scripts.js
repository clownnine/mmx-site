// === CONFIG ===
const PRESALE_CONTRACT = "0x3B8804d797cd0C9832d2F58CdFd4Bf808E4D82Dc";
const PRESALE_ABI = [
  { inputs: [], name: "buyTokens", outputs: [], stateMutability: "payable", type: "function" },
  { inputs: [], name: "tokensSold", outputs: [{ internalType: "uint256", name: "", type: "uint256" }], stateMutability: "view", type: "function" }
];
const totalTokens = 40000000;
const rate = 10000;
const minBNB = 0.05;
const WC_PROJECT_ID = "c4f6c9c9f9c8e8e8f9c9c9f9c8e8e8f9"; // Test ID

let provider, signer, contract, userAccount = null;
let wcProvider;

// Wait for DOM to load completely
document.addEventListener('DOMContentLoaded', function() {
    initializeApp();
});

function initializeApp() {
    // UI Elements
    const connectBtn = document.getElementById("connect-wallet");
    const walletInfo = document.getElementById("wallet-address");
    const buyBtn = document.getElementById("buy-btn");
    const amountInputEl = document.getElementById("bnb-amount");
    const preview = document.getElementById("token-preview");
    const walletModal = document.getElementById("wallet-modal");
    const closeModal = walletModal ? walletModal.querySelector(".close-btn") : null;

    // Check if elements exist
    if (!connectBtn || !walletModal) {
        console.error("Required elements not found");
        return;
    }

    let buyStatus = document.getElementById("buy-status");
    if (!buyStatus) {
        buyStatus = document.createElement("p");
        buyStatus.id = "buy-status";
        if (buyBtn) {
            buyBtn.insertAdjacentElement("afterend", buyStatus);
        }
    }

    // Open / Close Modal
    connectBtn.addEventListener("click", () => {
        walletModal.style.display = "flex";
    });

    if (closeModal) {
        closeModal.addEventListener("click", () => walletModal.style.display = "none");
    }

    window.onclick = (e) => { 
        if(e.target === walletModal) walletModal.style.display = "none"; 
    };

    // Wallet Buttons
    const metamaskBtn = document.getElementById("wallet-metamask");
    const walletconnectBtn = document.getElementById("wallet-walletconnect");
    
    if (metamaskBtn) {
        metamaskBtn.addEventListener("click", connectInjected);
    }
    if (walletconnectBtn) {
        walletconnectBtn.addEventListener("click", connectWalletConnect);
    }

    // Initialize other functionality
    updatePresaleCountdown();
    updateProgressBar();
    
    // Set up intervals
    setInterval(updatePresaleCountdown, 1000);
    setInterval(updateProgressBar, 30000); // Every 30 seconds
}

// Check if we're on mobile
function isMobile() {
    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
}

// === IMPROVED WALLET HANDLERS ===
async function connectInjected() {
    try {
        console.log("Attempting injected wallet connection...");
        
        if (!window.ethereum) {
            if (isMobile()) {
                console.log("Mobile device detected, trying WalletConnect...");
                return connectWalletConnect();
            } else {
                window.open("https://metamask.io/download/", "_blank");
                return;
            }
        }

        // Request account access
        const accounts = await window.ethereum.request({ 
            method: 'eth_requestAccounts' 
        });
        
        provider = new ethers.BrowserProvider(window.ethereum);
        signer = await provider.getSigner();
        userAccount = accounts[0];
        
        await afterConnect();
        
        // Listen for account changes
        window.ethereum.on('accountsChanged', handleAccountsChanged);
        window.ethereum.on('chainChanged', handleChainChanged);
        
    } catch (error) {
        console.error("Injected wallet connection failed:", error);
        alert("Wallet connection failed: " + (error.message || "Please try again."));
    }
}

async function connectWalletConnect() {
    try {
        console.log("Attempting WalletConnect connection...");
        
        // Check if WalletConnect is available
        if (typeof WalletConnectEthereumProvider === 'undefined') {
            throw new Error("WalletConnect library not loaded");
        }

        // Initialize WalletConnect with simpler config
        wcProvider = await WalletConnectEthereumProvider.init({
            projectId: WC_PROJECT_ID,
            chains: [1, 56], // Ethereum + BSC
            showQrModal: true,
        });

        await wcProvider.enable();
        
        provider = new ethers.BrowserProvider(wcProvider);
        signer = await provider.getSigner();
        userAccount = await signer.getAddress();
        
        await afterConnect();
        
        wcProvider.on("disconnect", handleDisconnect);
        
    } catch (error) {
        console.error("WalletConnect connection failed:", error);
        if (error.message?.includes("User closed modal") || error.message?.includes("user rejected")) {
            return; // User cancelled, no alert needed
        }
        alert("WalletConnect failed: " + (error.message || "Please try again."));
    }
}

// Handle account changes
function handleAccountsChanged(accounts) {
    if (accounts.length === 0) {
        disconnectWallet();
    } else if (accounts[0] !== userAccount) {
        userAccount = accounts[0];
        updateUI();
    }
}

function handleChainChanged() {
    window.location.reload();
}

function handleDisconnect() {
    disconnectWallet();
}

// === AFTER CONNECT ===
async function afterConnect() {
    try {
        contract = new ethers.Contract(PRESALE_CONTRACT, PRESALE_ABI, signer);
        
        // Update UI
        const walletModal = document.getElementById("wallet-modal");
        const connectBtn = document.getElementById("connect-wallet");
        const walletInfo = document.getElementById("wallet-address");
        
        if (walletModal) walletModal.style.display = "none";
        if (connectBtn) connectBtn.style.display = "none";
        if (walletInfo) {
            walletInfo.style.display = "inline-block";
            walletInfo.textContent = `Connected: ${userAccount.slice(0,6)}...${userAccount.slice(-4)}`;
        }
        
        showDisconnectButton();
        await updateProgressBar();
        updatePresaleCountdown();
        updateBuyButtonState();
        
    } catch (error) {
        console.error("After connect error:", error);
    }
}

// Disconnect Wallet
function disconnectWallet() {
    try {
        if (wcProvider) { 
            wcProvider.disconnect(); 
            wcProvider = null; 
        }
        
        if (window.ethereum) {
            window.ethereum.removeListener('accountsChanged', handleAccountsChanged);
            window.ethereum.removeListener('chainChanged', handleChainChanged);
        }
        
        provider = signer = contract = userAccount = null;
        updateUI();
        
    } catch (error) {
        console.error("Disconnect error:", error);
    }
}

function updateUI() {
    const connectBtn = document.getElementById("connect-wallet");
    const walletInfo = document.getElementById("wallet-address");
    
    if (connectBtn) connectBtn.style.display = "inline-block";
    if (walletInfo) walletInfo.style.display = "none";
    hideDisconnectButton();
    updateBuyButtonState();
}

function showDisconnectButton() {
    let btn = document.getElementById("disconnect-wallet");
    if(!btn){
        btn = document.createElement("button");
        btn.id = "disconnect-wallet";
        btn.className = "cta-btn";
        btn.textContent = "Disconnect";
        btn.style.marginLeft = "12px";
        btn.style.background = "#ff4444";
        
        const walletInfo = document.getElementById("wallet-address");
        if (walletInfo && walletInfo.parentNode) {
            walletInfo.parentNode.insertBefore(btn, walletInfo.nextSibling);
            btn.addEventListener("click", disconnectWallet);
        }
    }
    btn.style.display = "inline-block";
}

function hideDisconnectButton() {
    const btn = document.getElementById("disconnect-wallet");
    if(btn) btn.style.display = "none";
}

// === BUY TOKENS ===
function initializeBuyButton() {
    const buyBtn = document.getElementById("buy-btn");
    if (buyBtn) {
        buyBtn.addEventListener("click", async () => {
            if(!userAccount){ 
                alert("Please connect wallet first."); 
                return; 
            }
            const amountInputEl = document.getElementById("bnb-amount");
            const bnbAmount = parseFloat(amountInputEl.value);
            if(!bnbAmount || bnbAmount < minBNB){ 
                alert(`Minimum ${minBNB} BNB`); 
                return; 
            }
            try{
                const tx = await contract.buyTokens({value: ethers.parseEther(bnbAmount.toString())});
                await tx.wait();
                alert("Purchase successful!");
                amountInputEl.value = ""; 
                const preview = document.getElementById("token-preview");
                if (preview) preview.textContent = "";
                updateProgressBar(); 
                updateBuyButtonState();
            } catch(err) { 
                console.error(err); 
                alert("Transaction failed."); 
            }
        });
    }
}

// Initialize buy button when DOM loads
document.addEventListener('DOMContentLoaded', initializeBuyButton);

// === CALCULATOR ===
function initializeCalculator() {
    const amountInputEl = document.getElementById("bnb-amount");
    if (amountInputEl) {
        amountInputEl.addEventListener("input", () => {
            const bnb = parseFloat(amountInputEl.value);
            const preview = document.getElementById("token-preview");
            if (preview) {
                preview.textContent = bnb > 0 ? `You will receive ≈ ${(bnb*rate).toLocaleString()} MMX` : "";
            }
            updateBuyButtonState();
        });
    }
}

document.addEventListener('DOMContentLoaded', initializeCalculator);

// === BUTTON STATE ===
function updateBuyButtonState(){
    const buyBtn = document.getElementById("buy-btn");
    const amountInputEl = document.getElementById("bnb-amount");
    const buyStatus = document.getElementById("buy-status");
    
    if (!buyBtn || !amountInputEl || !buyStatus) return;
    
    const bnb = parseFloat(amountInputEl.value);
    if(!userAccount || !bnb || bnb < minBNB){
        buyBtn.disabled = true; 
        buyBtn.style.background = "#555"; 
        buyBtn.style.cursor = "not-allowed";
        buyStatus.textContent = !userAccount ? "🔒 Connect wallet" : "🔒 Enter at least " + minBNB + " BNB"; 
        return;
    }
    buyBtn.disabled = false; 
    buyBtn.style.background = "#28a745"; 
    buyBtn.style.cursor = "pointer"; 
    buyStatus.textContent = "";
}

// === COUNTDOWN ===
function updatePresaleCountdown(){
    const countdown = document.getElementById("presale-countdown");
    const buySection = document.getElementById("buy-section");
    
    if (!countdown) return;
    
    const presaleStart = new Date("2025-11-11T12:00:00Z");
    const diff = presaleStart - new Date();
    
    if (diff <= 0) { 
        countdown.textContent = "Presale is Live!"; 
        if (buySection) buySection.style.display = "block"; 
        updateBuyButtonState(); 
        return; 
    }
    
    if (buySection) buySection.style.display = "block";
    
    const buyBtn = document.getElementById("buy-btn");
    const buyStatus = document.getElementById("buy-status");
    
    if (buyBtn) {
        buyBtn.disabled = true; 
        buyBtn.style.background = "#555"; 
        buyBtn.style.cursor = "not-allowed";
    }
    if (buyStatus) buyStatus.textContent = "🔒 Presale not started yet.";
    
    const days = Math.floor(diff/(1000*60*60*24));
    const hours = Math.floor((diff/(1000*60*60))%24);
    const minutes = Math.floor((diff/(1000*60))%60);
    const seconds = Math.floor((diff/1000)%60);
    countdown.textContent = `${days}d ${hours}h ${minutes}m ${seconds}s`;
}

// === PROGRESS BAR ===
async function updateProgressBar(){
    if(!contract) return;
    try{
        const soldTokens = await contract.tokensSold();
        const sold = Number(soldTokens);
        const percent = (sold/totalTokens)*100;
        
        const progressBar = document.getElementById("progress-bar");
        const progressText = document.getElementById("progress-text");
        
        if (progressBar) progressBar.style.width = percent + "%";
        if (progressText) progressText.textContent = `${sold.toLocaleString()} / ${totalTokens.toLocaleString()} MMX Sold`;
    } catch(err) { 
        console.error("Progress bar error:", err); 
    }
}