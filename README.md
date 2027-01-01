# ⚡ Bechedaw — Backend API

**Powering Bangladesh's Community Buy & Sell Marketplace.**

Bechedaw is a full-stack, community-driven second-hand marketplace designed to make buying and selling pre-owned products simple, accessible, and secure.

This repository contains the **Bechedaw Backend API**, responsible for authentication, user management, product listings, order processing, payment verification, seller applications, notifications, and administrative operations.

Built with Node.js, Express, and MongoDB, the backend provides a structured REST API that powers the Bechedaw frontend and its marketplace ecosystem.

---

## 🌐 Live Applications

| Resource | Link |
|---|---|
| 🌍 Live Website | [Bechedaw Marketplace](https://bechedaw-oldmart.vercel.app/) |
| ⚡ Production API | [Bechedaw Backend API](https://bechedaw-oldmart-api.vercel.app/) |
| 💻 Frontend Repository | [Bechedaw Client](https://github.com/MrArg3/Bechedaw-Client) |

---

## ✨ Core Features

### 🔐 Authentication & User Management
- JWT-based authentication and authorization.
- User registration, login, and logout.
- Profile management.
- Protected API endpoints.
- Role-based access control.

### 🛍️ Marketplace & Listings
- Public product listing discovery.
- Featured product management.
- Product search, filtering, and detailed views.
- Seller listing creation, editing, and deletion.
- Listing moderation and approval workflow.

### 👤 Buyer & Seller Management
- Wishlist and favorite products.
- Order placement and tracking.
- Seller applications and approval workflow.
- Seller sales dashboard and order management.
- Product reviews and ratings.
- Notifications and contact messages.

### 🛡️ Administration
- User management.
- Seller application review and approval.
- Product listing moderation.
- Category management.
- Transaction and order management.
- Administrative dashboard support.

### 💳 Payment Integration
- Stripe Checkout integration.
- Payment verification.
- Order payment status management.
- Secure server-side payment processing.

### 🤖 AI & System Services
- AI shopping assistant powered by Google Gemini.
- Database-only fallback for AI assistant functionality.
- MongoDB health monitoring.
- Vercel serverless deployment support.

---

## 🛠️ Technology Stack

| Technology | Purpose |
|---|---|
| 🟢 Node.js | JavaScript runtime |
| 🚀 Express 5 | Backend framework |
| 🍃 MongoDB | NoSQL database |
| 🔐 Better Auth | Authentication |
| 🛡️ JWT / JOSE | Token handling and security |
| 💳 Stripe | Payment processing |
| 🤖 Google Gemini | AI integration |
| ☁️ Vercel | Serverless deployment |

---

## 📂 Project Structure

```text
Bechedaw-Server/
│
├── api/
│   └── index.js              # Vercel serverless entry point
│
├── scripts/
│   ├── seed.js               # Database seed script
│   └── ...                   # Additional utility scripts
│
├── src/
│   ├── app.js                # Express application and route mounting
│   ├── server.js             # Local development server
│   │
│   ├── config/               # Database, authentication, Stripe
│   ├── middleware/           # Authentication and authorization
│   ├── modules/              # Marketplace API modules
│   ├── services/             # Shared application services
│   └── utils/                # HTTP and security utilities
│
├── vercel.json               # Vercel deployment configuration
├── package.json              # Dependencies and scripts
└── .env                      # Environment configuration
```

---

## ⚙️ Getting Started

Follow these instructions to set up the Bechedaw backend locally.

### 📋 Prerequisites

Make sure you have the following installed:

- Node.js 18 or newer
- npm
- MongoDB database
- Stripe account (optional, for payment integration)
- Google Gemini API key (optional, for AI functionality)

### 1️⃣ Clone the Repository

```bash
git clone <repository-url>
cd <repository-directory>
```

### 2️⃣ Install Dependencies

```bash
npm install
```

### 3️⃣ Configure Environment Variables

Create a `.env` file in the project root directory.

```env
# Database Configuration
MONGODB_URI=mongodb://localhost:27017
MONGODB_DB=Bechedaw

# Server Configuration
PORT=7000
NODE_ENV=development

# Frontend & CORS Configuration
CORS_ORIGINS=http://localhost:3000
FRONTEND_URL=http://localhost:3000

# Authentication
BETTER_AUTH_SECRET=replace-with-a-long-random-secret

# Stripe Payment Integration
STRIPE_SECRET_KEY=
STRIPE_CURRENCY=usd
ALLOW_MOCK_PAYMENTS=false

# Google Gemini AI
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite
```

**Security Notice:** Never commit your `.env` file or expose private credentials in your repository.

### 4️⃣ Start the Development Server

Run the development server:

```bash
npm run dev
```

Alternatively, start the server without watch mode:

```bash
npm start
```

The local backend API will be available at:

```text
http://localhost:7000
```

---

## 🔌 API Documentation

Bechedaw provides a RESTful API with JSON-based request and response handling.

The following endpoints represent the main API modules.

| Module | Base Endpoint | Functionality |
|---|---|---|
| ❤️ Health | `/api/health` | API and database health monitoring |
| 🔐 Authentication | `/api/auth` | Registration, login, profile, logout |
| 👥 Users | `/api/users` | Wishlist and user management |
| 🏷️ Categories | `/api/categories` | Category discovery and administration |
| 🛍️ Listings | `/api/listings` | Product discovery, seller operations, moderation |
| 📦 Orders | `/api/orders` | Checkout, payment verification, order management |
| 💳 Payments | `/api/payments` | Payment verification and status |
| ⭐ Reviews | `/api/reviews` | Product reviews |
| 🏪 Seller Applications | `/api/seller-applications` | Seller applications and administrative review |
| 🔔 Notifications | `/api/notifications` | Notification retrieval and read status |
| 📊 Dashboards | `/api/dashboard` | Buyer, seller, and admin dashboard data |
| 🤖 AI Assistant | `/api/ai` | AI-powered shopping assistant |
| 📩 Contact | `/api/contact` | Contact message submission |

**Authentication:** Protected endpoints require valid authentication through the application's authentication flow and applicable authorization checks.

### ❤️ API Health Check

Verify that the production API is responding:

```bash
curl https://bechedaw-oldmart-api.vercel.app/api/health
```

---

## 🗄️ Database Seeding

If you want to populate the database with the project's seed data, execute:

```bash
npm run seed
```

**Important:** Review `scripts/seed.js` before running it, especially when working with a shared or production database.

---

## 💳 Payment Integration

Bechedaw integrates Stripe to handle marketplace payments.

### Payment Workflow

1. The frontend initiates a checkout request.
2. The backend processes the request and creates a Stripe Checkout Session.
3. The buyer is redirected to Stripe Checkout.
4. Stripe redirects the buyer after checkout.
5. The backend verifies the payment.
6. The order payment status is updated based on verification.

**Security:** Stripe secret keys and payment verification logic must remain on the backend. Never expose private payment credentials to the frontend.

---

## 🤖 AI Assistant Integration

Bechedaw includes an AI shopping assistant powered by Google Gemini.

The backend provides an AI chat endpoint:

```text
/api/ai
```

The assistant also supports a database-only fallback when the AI integration is unavailable.

Configure the following environment variables:

```env
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
```

---

## 🌍 Deployment

The backend is configured for deployment on **Vercel** using:

- `api/index.js` — Serverless API entry point.
- `vercel.json` — Deployment and routing configuration.

### 🚀 Production Configuration

| Configuration | Value |
|---|---|
| Production API | `https://bechedaw-oldmart-api.vercel.app` |
| Frontend URL | `https://bechedaw-oldmart.vercel.app` |
| Deployment Platform | Vercel |

### Deployment Checklist

1. Connect the backend repository to Vercel.
2. Configure all required environment variables.
3. Connect the production MongoDB database.
4. Configure `CORS_ORIGINS` with the deployed frontend origin.
5. Configure Stripe credentials if payments are enabled.
6. Configure Gemini credentials if AI functionality is enabled.
7. Deploy the application.
8. Verify the production health endpoint and essential API operations.

### Frontend API Configuration

For local development:

```env
NEXT_PUBLIC_API_URL=http://localhost:7000/api
```

For production:

```env
NEXT_PUBLIC_API_URL=https://bechedaw-oldmart-api.vercel.app/api
```

---

## 🔒 Security Best Practices

- Keep database credentials and API secrets in environment variables.
- Protect private endpoints with authentication and authorization middleware.
- Validate user permissions before performing sensitive operations.
- Verify payments on the backend.
- Configure CORS to allow trusted frontend origins.
- Never expose private credentials through public environment variables.
- Review seed scripts before executing them against production databases.

---

## 🧰 Development Commands

| Command | Description |
|---|---|
| `npm install` | Install project dependencies |
| `npm run dev` | Start the development server |
| `npm start` | Start the regular server |
| `npm run seed` | Populate the database with seed data |

---

## 🤝 Frontend Integration

The Bechedaw backend powers the following frontend application:

**[🛍️ Bechedaw Client — GitHub Repository](https://github.com/MrArg3/Bechedaw-Client)**

The client communicates with this API to provide marketplace functionality, authentication, role-based dashboards, order management, payments, and AI-assisted shopping.

---

## 📄 License

No license has been specified for this repository.

---

## 👨‍💻 Developer

**Bechedaw — Backend API**

Designed and developed with ❤️ using Node.js, Express, MongoDB, and modern web technologies.

**Explore. Buy. Sell. Reuse. ♻️**

