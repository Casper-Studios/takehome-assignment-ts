# Casper Takehome Assessment

[Google Doc](https://docs.google.com/document/d/1Yb0S9QSm5RrmgfqJv0nJxESC2tGGCyE---NIA9NF5OA/edit?tab=t.0)

Automatically enhances recipes by analyzing and applying community-tested modifications from AllRecipes.com. Uses LLM processing to extract meaningful recipe tweaks and apply them with full citation tracking.

## Techstack

- 🚀 Server-side rendering
- ⚡️ Hot Module Replacement (HMR)
- 📦 Asset bundling and optimization
- 🔄 Data loading and mutations
- 🔒 TypeScript by default
- 🎉 TailwindCSS for styling
- 🔐 Better Auth integration
- 🗄️ Drizzle ORM with D1 Database
- 📡 tRPC API
- 📖 [React Router docs](https://reactrouter.com/)

## Getting Started

### Installation

Install the dependencies:

```bash
bun install
```

### Development

Start the development server with HMR:

```bash
bun run dev
```

Your application will be available at `http://localhost:5173`.

### Authentication Setup

This project uses [Better Auth](https://better-auth.com/) for authentication. The authentication secret is stored in `.dev.vars` for local development and has been pre-configured with a secure random value.

For production deployment, set the secret using Wrangler:

```bash
# Generate a new secret
openssl rand -base64 32

# Set the secret in Cloudflare
wrangler secret put BETTER_AUTH_SECRET
```

The authentication API is available at `/api/auth/*`.


## Building and Deploy to Cloudflare

Create a production build:

```bash
bun run deploy
```

## Styling

This template comes with [Tailwind CSS](https://tailwindcss.com/) already configured for a simple default starting experience. You can use whatever CSS framework you prefer.

---

Built with ❤️ using React Router.


---

## 