# Foodtrace


### Blockchain-Based Food Supply Chain Traceability

FoodTrace är ett blockchainprojekt som gör det möjligt
att följa en livsmedelsprodukt från producent till butik.

Projektet börjar med kyckling.

Kunden kan skanna en QR-kod och se produktens historia
utan att skapa ett konto eller använda MetaMask.

## 1. Problem

Kunder kan ofta se produktnamn och ursprungsland,
men inte alltid hela produktens resa.

FoodTrace visar de steg som registrerats under
produktion, bearbetning, kvalitetskontroll,
kylförvaring, transport och leverans till butik.

## 2. Lösning

FoodTrace använder en smart contract på blockchain
för att registrera viktiga händelser.

Varje produktparti har ett unikt Batch ID.

Olika aktörer registrerar information med sina
blockchain-wallets och MetaMask.

Kunden öppnar en publik produktsida via QR-kod.

## 3. Supply Chain

Producer
  |
  v
Processor
  |
  v
Quality Inspector
  |
  v
Cold Storage
  |
  v
Transporter
  |
  v
Retailer
  |
  v
Customer (QR Code)

## 4. Roller

| Role | Funktion |
|---|---|
| Admin | Registrerar nya aktörer och tilldelar roller |
| Producer | Skapar nya produktpartier |
| Processor | Registrerar bearbetning |
| QualityInspector | Kontrollerar och godkänner kvalitet |
| ColdStorage | Registrerar plats och temperatur |
| Transporter | Registrerar transport |
| Retailer | Bekräftar mottagning och skapar QR-kod |
| Customer | Läser produkthistorik utan inloggning |

## 5. Technology Stack

### Frontend
- React
- Vite
- Tailwind CSS
- React Router
- qrcode.react
- MetaMask

### Backend
- Node.js
- Express
- JWT Authentication
- Role-Based Access Control (RBAC)
- viem

### Blockchain
- Solidity
- Hardhat
- FoodTrace.sol
- Local Blockchain (Chain ID: 31337)

### Database
- MongoDB Atlas
- Används bland annat för tillfälliga
  wallet authentication challenges

### Infrastructure
- Docker
- Docker Compose
- GitHub

## 6. System Architecture

React Frontend
      |
      | REST API
      v
Node.js + Express Backend
      |
      |---- MongoDB Atlas
      |
      |---- viem ---- FoodTrace Smart Contract
                             |
                             v
                       Hardhat Blockchain

MetaMask används för att signera blockchain-transaktioner.

Backend kontrollerar användarens roll och
förbereder en transaktion.

Användaren godkänner sedan transaktionen i MetaMask.

## 7. Main Features

- Wallet login med MetaMask
- JWT Authentication
- Dynamic Role-Based Dashboard
- Create Product Batch
- Transfer Custody
- Processing Checkpoint
- Quality Inspection
- Cold Storage Temperature Recording
- Transport Checkpoint
- Retailer Receipt
- Customer QR Code
- Public Product History Timeline
- Admin Role Assignment

## 8. Example Product

Product: Chicken Breast

Batch ID: CHK-2026-002

Country of Origin: Sweden

Quality Status: Approved

Final Stage: Retail

Recorded Blockchain Events: 11

Exemplet visar en komplett kedja från
produktion till mottagning i butik.

## 9. Project Structure

foodtrace/
  frontend/
    src/
      components/
      context/
      features/
      pages/

  backend/
    src/
      config/
      middleware/
      routes/

  blockchain/
    contracts/
      FoodTrace.sol
    ignition/
    test/

  docs/
    project-plan.md
    architecture.md

  compose.yml
  README.md

## 10. Run Locally

Requirements:
- Node.js
- Docker
- MetaMask
- MongoDB Atlas connection
- Hardhat local blockchain

The project uses the following local services:

Frontend:
http://localhost:5173

Backend:
http://localhost:3000

Blockchain RPC:
http://127.0.0.1:8545

The Hardhat node runs separately from Docker Compose.

After configuring the required environment variables
and starting the local blockchain, start the app:

```bash
docker compose up --build
```

Check the backend:

```bash
curl http://localhost:3000/api/health
```

Check the blockchain:

```bash
curl http://localhost:3000/api/blockchain/status
```

Important:
The local Hardhat blockchain is temporary.
Restarting or resetting the node may remove local
transactions and contract state.

Do not commit passwords, private keys,
wallet seed phrases or JWT secrets.

## 11. Public Customer Demo

Example URL:

http://localhost:5173/product/CHK-2026-002

The customer can see:

- Product name
- Batch ID
- Country of origin
- Quality status
- Retail status
- Product journey timeline
- Checkpoint timestamps
- Recorded storage temperature
- Custody transfers

No login or MetaMask is required.

## 12. Testing

The MVP has been manually tested.

Completed checks include:

- Blockchain connection and contract deployment
- Authentication required for protected APIs
- Role-based authorization
- Invalid Batch ID handling
- Batch data integrity
- Public customer access without login
- Duplicate retailer receipt rejection
- Blockchain history integrity

Example batch CHK-2026-002 contains 11
recorded supply chain events.

These tests do not represent a full
production security audit.

## 13. Limitations

FoodTrace is currently a local educational MVP.

- The application uses a local Hardhat blockchain.
- Blockchain records depend on data entered by actors.
- Blockchain does not independently verify physical events.
- The system has not been production security audited.
- Some planned functions, such as IoT integration
  and realtime updates, are future improvements.
- Additional security and deployment work is required
  before using real supply chain data.

## 14. Future Improvements

- Deploy to a public blockchain testnet
- IoT temperature sensor integration
- Product recall management
- Support for additional food products
- Enhanced analytics dashboard
- Production deployment
- Extended automated testing

## 15. Project Purpose

FoodTrace är ett individuellt blockchainprojekt.

Målet är att visa hur blockchain, smart contracts,
backend och frontend kan användas tillsammans
för att skapa spårbarhet inom livsmedelskedjan.

Projektet är utvecklat som en utbildningsprototyp.
