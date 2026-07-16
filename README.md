# SchemaForge v2 🚀

**SchemaForge** is an autonomous AI-powered database architect for PostgreSQL. Design, visualize, and deploy complex database schemas directly from natural language using top LLMs (Claude, Gemini, OpenAI). It bridges the gap between conversational AI and live database management.

![SchemaForge Banner](https://via.placeholder.com/800x400.png?text=SchemaForge+v2)

## ✨ Features

- **🧠 Autonomous AI Architect**: Just describe your system (e.g., "Build an e-commerce platform with products and users") and SchemaForge's AI will generate the entire schema structure instantly.
- **📊 Live Interactive ERD Canvas**: Automatically visualizes your tables and relationships as you chat.
- **⚡ 1-Click Database Deployment**: Connect to your local or remote PostgreSQL database and deploy schemas with a single click.
- **🔄 Two-way Synchronization**: Edit the schema visually, via SQL, or through the AI, and everything stays perfectly synced.
- **📝 Intelligent SQL Generation**: Advanced foreign key handling, junction tables for Many-to-Many relationships, and smart indexing built-in.
- **🔌 Multi-Provider Support**: Supports Gemini, Anthropic (Claude), OpenAI, NVIDIA NIM, and OpenRouter natively.

## 🚀 Quick Start

### 1. Clone the repository
```bash
git clone https://github.com/abdelrhmanHasaan/SchemaForge.v2.git
cd SchemaForge.v2
```

### 2. Install dependencies
```bash
npm install
```

### 3. Start the application
```bash
npm run dev
```

### 4. Connect to your Database
- Open your browser to `http://localhost:3000` (or whichever port Vite exposes).
- Click the **Database Connection** button in the top right.
- Use the **Quick Start** button if you are running a local PostgreSQL instance on port `5432` with username `postgres` and no password.

## 🤖 Configuring AI Providers

1. Open **Settings** (gear icon).
2. Choose your preferred AI Provider (e.g., Anthropic, Gemini, OpenAI, or NVIDIA).
3. Enter your API Key.
4. Select the model.
5. Close settings and start designing your schema!

## 🛠️ Tech Stack

- **Frontend**: React 19, TypeScript, TailwindCSS v4, Zustand, React Flow (XYFlow), Framer Motion, Monaco Editor.
- **Backend/API Proxy**: Node.js, Express, Vite, PostgreSQL (pg).
- **AI SDKs**: @google/genai, @anthropic-ai/sdk, openai.

## 🤝 Contributing
Contributions, issues, and feature requests are welcome! Feel free to check the issues page.

## 📝 License
This project is open-source and available under the MIT License.
