# Bechedaw

Bechedaw is a full-stack second-hand marketplace. Users can browse and search pre-owned listings, save favorites, place orders, leave reviews, apply to become sellers, and receive notifications. Approved sellers can publish listings and manage sales, while administrators can moderate listings, categories, users, and seller applications.

## Links

- **Live website:** https://bechedaw-oldmart.vercel.app/
- **Public API:** https://bechedaw-oldmart-api.vercel.app
- **Frontend repository:** https://github.com/MrArg3/Bechedaw-Client

## Features

- JWT-based registration, login, profile management, and logout
- Public listing discovery, featured listings, filtering, search, and details
- Seller listing creation, editing, deletion, and sales dashboard
- Wishlist, reviews, notifications, and contact messages
- Seller application and approval workflow
- Buyer checkout, payment verification, order tracking, and seller order management
- Stripe payment integration
- Admin moderation for users, sellers, listings, categories, and transactions
- User, seller, and admin dashboards
- AI assistant endpoint with a database-only fallback
- MongoDB health reporting and Vercel serverless deployment support

## Tech stack

- Node.js
- Express 5
- MongoDB
- Better Auth
- JWT / JOSE
- Stripe
- Google Gemini
- Vercel

## Getting started

### Prerequisites

- Node.js 18 or newer
- npm
- A MongoDB database
- Optional: Stripe and Gemini credentials

### Installation

```bash
npm install
```

Create a `.env` file in the project root:

```env
MONGODB_URI=mongodb://localhost:27017
MONGODB_DB=Bechedaw
PORT=7000
NODE_ENV=development
CORS_ORIGINS=http://localhost:3000
FRONTEND_URL=http://localhost:3000
BETTER_AUTH_SECRET=replace-with-a-long-random-secret

# Optional integrations
STRIPE_SECRET_KEY=
STRIPE_CURRENCY=usd
ALLOW_MOCK_PAYMENTS=false
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite
```

Start the API:

```bash
npm run dev
```

For a non-watch development server:

```bash
npm start
```

The local API will be available at `http://localhost:7000`.

## API overview

The API uses JSON responses. Protected endpoints require authentication through the application's auth flow.

| Area | Base path | Main operations |
| --- | --- | --- |
| Health | `/api/health` | API and database health |
| Authentication | `/api/auth` | Register, login, profile, logout |
| Users | `/api/users` | Wishlist and admin user management |
| Categories | `/api/categories` | Category discovery and admin CRUD |
| Listings | `/api/listings` | Listing discovery, seller CRUD, moderation |
| Orders | `/api/orders` | Checkout, payment verification, orders |
| Payments | `/api/payments` | Payment verification and status |
| Reviews | `/api/reviews` | Listing reviews |
| Seller applications | `/api/seller-applications` | Seller applications and review |
| Notifications | `/api/notifications` | Notification listing and read state |
| Dashboards | `/api/dashboard` | User, seller, and admin dashboards |
| AI assistant | `/api/ai` | Assistant chat |
| Contact | `/api/contact` | Contact message submission |

Example health check:

```bash
curl https://bechedaw-oldmart-api.vercel.app/api/health
```

## Database seed

If the project includes seed data, run:

```bash
npm run seed
```

Review `scripts/seed.js` before running it against a shared or production database.

## Deployment

The project is prepared for Vercel serverless deployment through `api/index.js` and `vercel.json`. Configure the environment variables in the Vercel project and set `CORS_ORIGINS` to the deployed frontend origin.

For local frontend development, set the frontend API base URL to:

```text
http://localhost:7000
```

For the deployed frontend, use:

```text
https://bechedaw-oldmart-api.vercel.app
```

## Project structure

```text
api/                  Vercel serverless entry point
scripts/              Database seed and smoke-test scripts
src/
  app.js              Express app, middleware, and route mounting
  server.js           Local server entry point
  config/             Database, authentication, and Stripe configuration
  middleware/         Authentication and authorization middleware
  modules/            API feature modules
  services/           Shared services
  utils/              HTTP and security utilities
vercel.json           Vercel routing configuration
```

## License

No license has been specified for this repository.
