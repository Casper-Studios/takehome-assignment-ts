# Casper Takehome Assessment

[Google Doc](https://docs.google.com/document/d/1Yb0S9QSm5RrmgfqJv0nJxESC2tGGCyE---NIA9NF5OA/edit?tab=t.0)

Automatically enhances recipes by analyzing and applying community-tested modifications from AllRecipes.com. Uses LLM processing to extract meaningful recipe tweaks and apply them with full citation tracking.

## Tech Stack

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

## Prerequisites

Before you begin, make sure you have the following installed and set up:

1. **Bun** - JavaScript runtime and package manager
   ```bash
   curl -fsSL https://bun.sh/install | bash
   ```
   Or visit [bun.sh](https://bun.sh) for other installation methods.

2. **Cloudflare Account** - Sign up for a free account at [cloudflare.com](https://dash.cloudflare.com/sign-up)

3. **Wrangler CLI** - Cloudflare's command-line tool
   ```bash
   bun install -g wrangler
   ```

## Getting Started

### Step 1: Install Dependencies

```bash
bun install
```

### Step 2: Login to Cloudflare

Make sure you're authenticated with Cloudflare:

```bash
wrangler login
```

### Step 3: Run the Setup Script

Run the first-time setup script to create all necessary Cloudflare resources (D1 database, R2 bucket, workflows) and deploy your app:

```bash
bun run setup
```

The setup script will:
- Create a D1 database for your project
- Create an R2 bucket for file storage
- Generate authentication secrets
- Run database migrations

Follow the prompts to complete the setup.

### Step 4: Environment Variables

Get your credentials and add them to your `.env` file:

- **CLOUDFLARE_ACCOUNT_ID**: Go to the [Cloudflare Dashboard](https://dash.cloudflare.com) - Your Account ID is displayed on the right sidebar of the Overview page
- **CLOUDFLARE_API_TOKEN**: Go to [Cloudflare API Tokens](https://dash.cloudflare.com/profile/api-tokens), click "Create Token", use the "Edit Cloudflare Workers" template or create a custom token with Workers permissions
- **OPENAI_API_KEY** (or your chosen LLM provider's API key): Get your API key from your LLM provider

```bash
CLOUDFLARE_ACCOUNT_ID=your_account_id
CLOUDFLARE_API_TOKEN=your_api_token
OPENAI_API_KEY=your_openai_api_key
```

Then generate the TypeScript types:

```bash
bun typegen
```

### Step 5: Local Development

Start the development server with HMR:

```bash
bun run dev
```

Your application will be available at `http://localhost:5173`.

### Step 6: Populate Sample Data

Once the app is running, open [http://localhost:5173](http://localhost:5173) in your browser and create an account:

![Sign Up](public/screenshots/signup.png)

After signing in, you'll see the dashboard with two workflow sections:

![Dashboard](public/screenshots/dashboard.png)

To populate the database with sample recipes:

1. **Run the Scraper Workflow** - The dashboard comes pre-filled with example AllRecipes URLs. Click "Start All" to scrape the recipe data.

2. **Copy the Recipe ID** - After the scraper completes, copy the recipe ID from the output.

3. **Run the Pipeline Workflow** - Paste the recipe ID into the "Recipe ID" field and click "Start Pipeline Workflow" to run the LLM analysis and extract modifications.

This will populate your database with recipe data that you can use for development and testing.

### Step 7: Database Inspection (Optional)

You can view and interact with your database using Drizzle Studio:

```bash
bun run db:studio
```

This will open a visual interface to browse your database tables, run queries, and inspect your data.

## LLM Configuration

This project uses an LLM for recipe analysis and modification. You are free to use any LLM provider you prefer:

- **OpenAI** - [platform.openai.com/api-keys](https://platform.openai.com/api-keys)
- **Anthropic (Claude)** - [console.anthropic.com](https://console.anthropic.com)
- **Cerebras** - [cloud.cerebras.ai](https://cloud.cerebras.ai)
- **Groq** - [console.groq.com](https://console.groq.com)
- **Or any other OpenAI-compatible provider**

### Example: Using Cloudflare AI Gateway

You can use Cloudflare's AI Gateway to route requests to any provider using the OpenAI SDK:

```typescript
import OpenAI from "openai";

const client = new OpenAI({
  apiKey: "YOUR_PROVIDER_API_KEY",
  baseURL: "https://gateway.ai.cloudflare.com/v1/{account_id}/{gateway_id}/compat",
});

const response = await client.chat.completions.create({
  model: "anthropic/claude-sonnet-4-5", // or "groq/llama-3.1-70b", "cerebras/llama-3.1-70b", etc.
  messages: [{ role: "user", content: "What is Cloudflare?" }],
});
```

Update the model configuration in your code to match your chosen provider.

