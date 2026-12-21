<div align="center">
 
<img src="assets/banner.svg" width="100%" alt="ResearchGraph: your research, as a living graph">
 
<img src="https://readme-typing-svg.demolab.com?font=Fira+Code&size=22&duration=2800&pause=700&color=58A6FF&center=true&vCenter=true&width=700&lines=Local-first+visual+research+workspace;Agents+propose.+You+approve.;Experiments+that+remember+their+failures;What-If+branches%2C+side+by+side" alt="ResearchGraph highlights">
 
<br>
 
<img src="https://skillicons.dev/icons?i=react,ts,vite,tailwind,fastapi,py,sqlite,pytorch" alt="React, TypeScript, Vite, Tailwind, FastAPI, Python, SQLite, PyTorch">
 
<br><br>
 
<img src="assets/ticker.svg" width="100%" alt="Reader agent, approval gate, failure memory, What-If, WebSocket feed, clustering">
 
[**Features**](#-features) • [**Failure loop**](#-the-self-healing-loop) • [**Architecture**](#-architecture) • [**Quick start**](#-quick-start) • [**API**](#-api)
 
<img src="assets/hero.svg" width="100%" alt="Animated research graph">
 
</div>
 
<img src="assets/divider.svg" width="100%" alt="">
 
## ✨ Features
 
<table>
<tr>
<td width="50%" valign="top"><h3>🕸️ Graph canvas</h3>Drag, zoom, connect, resize and group color-coded nodes. Everything persists to SQLite, with a replay timeline.</td>
<td width="50%" valign="top"><h3>🔀 What-If branches</h3>Type a hypothesis and compare baseline vs. branch on BLEU, loss and time, with an LLM explanation.</td>
</tr>
<tr>
<td valign="top"><h3>🤖 Reader agent</h3>Summarizes papers and questions, clusters them with <code>all-MiniLM-L6-v2</code> on CPU and suggests links.</td>
<td valign="top"><h3>🛡️ Human approval gate</h3><code>install_package</code> and <code>run_code</code> wait for Approve, Reject or Redirect. One toggle pauses all agents.</td>
</tr>
<tr>
<td valign="top"><h3>🔎 Global search</h3>Search titles, notes, tags, comments and topics, then jump straight to the node.</td>
<td valign="top"><h3>💾 Workspaces</h3>Multiple auto-saved workspaces with read-only share links.</td>
</tr>
</table>
 
**Views:** Graph · What-If · Topic · List / Grid
 
<img src="assets/divider.svg" width="100%" alt="">
 
## 🧬 The self-healing loop
 
<div align="center"><img src="assets/loop.svg" width="100%" alt="Run, failure, approval, fix, result, memory"></div>
 
<div align="center"><img src="assets/terminal.svg" width="100%" alt="Illustrative terminal: failed run, approval, rerun, saved fix"></div>
 
A tiny PyTorch Transformer trains on 5,000 samples, CPU only, streaming progress over WebSocket. When a run fails, you approve the fix, it reruns, and the fix is stored in **failure memory** for reuse next time.
 
> [!TIP]
> Set `DEMO_FORCE_FAILURE=true` to watch the whole loop using a missing `sacrebleu` module.
 
### 🎬 Watch it recover
 
<img src="assets/terminal.svg" width="100%" alt="Illustration: run fails, fix is approved, rerun succeeds">
 
## 🏗 Architecture
 
```mermaid
flowchart LR
    UI["React Flow UI"] <-->|REST| API["FastAPI"]
    API -->|WebSocket| UI
    API --> DB[("SQLite")]
    API --> LLM["Gemini / Groq / simulated"]
    API --> CL["MiniLM clustering"]
    API --> GATE{"Approval gate"}
    GATE --> EXP["CPU experiment"]
    EXP --> DB
```
 
## 🚀 Quick start
 
You need **Python 3.13+** and **Node.js 20+**.
 
**Terminal 1: backend**
 
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```
 
**Terminal 2: frontend**
 
```powershell
cd frontend
npm install
npm run dev
```
 
Open **http://localhost:5173**. API docs live at **http://127.0.0.1:8000/docs**.
 
<details>
<summary><b>⚙️ Configure <code>backend/.env</code></b></summary>
 
```env
LLM_PROVIDER=gemini   # or groq
GEMINI_API_KEY=your_gemini_api_key_here
GROQ_API_KEY=your_groq_api_key_here
GEMINI_MODEL=gemini-2.5-flash
GROQ_MODEL=llama-3.3-70b-versatile
DEMO_FORCE_FAILURE=true
```
 
No key, or a failed request? Responses fall back to clearly labeled `simulated` output. Never commit your `.env` file.
 
</details>
 
<details>
<summary><b>📁 Project structure</b></summary>
 
```text
researchgraph/
├── backend/
│   ├── experiments/train_small.py
│   └── app/          # main, models, llm, clustering, experiments, routers/
└── frontend/
    └── src/          # App.tsx, api.ts, types.ts, components/
```
 
</details>
 
## 🔌 API
 
<details>
<summary><b>View key endpoints</b></summary>
 
| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/health` | Health check |
| GET, POST | `/api/workspaces` | List or create |
| GET, PATCH, DELETE | `/api/workspaces/{id}` | Manage a workspace |
| GET | `/api/workspaces/{id}/overview` | Full state |
| POST | `/api/workspaces/{id}/share` | Share token |
| GET | `/api/share/{token}` | Read-only view |
| CRUD | `/api/nodes`, `/api/edges`, `/api/groups`, `/api/notes` | Graph data |
| POST | `/api/edges/{id}/decision` | Handle suggested link |
| GET | `/api/search?q=` | Search |
| POST | `/api/agents/reader/ingest` | Reader agent |
| GET, POST | `/api/approvals`, `/api/approvals/{id}/decide` | Approvals |
| POST | `/api/experiments/run` | Run experiment |
| POST | `/api/experiments/what-if` | Run What-If |
| WS | `/ws/{workspace_id}` | Live updates |
 
</details>
 
<div align="center">
 
### ⭐ Star the repo if it helped you connect the dots
 
<img src="https://capsule-render.vercel.app/api?type=waving&color=0:0d1117,50:1f6feb,100:8957e5&height=130&section=footer&animation=twinkling" width="100%" alt="">
 
</div>
 