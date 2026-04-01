# 💊 MediSnap — AI-Powered Pill Identification & Education

> 拍照即辨識，AI 藥師即時回答 — 讓每一顆藥都被看見、被理解

MediSnap is an AI-powered drug identification and patient education system. Users can take a photo of a pill, and the system will identify the drug using computer vision (YOLO), retrieve relevant medical information via RAG (MedBERT + ChromaDB), and generate Traditional Chinese patient education responses using an LLM.

![System Architecture](docs/architecture_overview.png)

---

## ✨ Features

- **📷 Photo Identification** — Take a photo or upload an image → YOLO detects the pill → AI provides complete drug education info
- **⌨️ Drug Name Search** — Type a partial drug name → fuzzy search matching → full information with source citations
- **📖 Drug Database** — Browse all 15 supported drugs A-Z with category tags, search, and one-tap AI consultation
- **🏥 AI Pharmacist Chat** — Follow-up questions answered by AI with TFDA/FDA source citations
- **🌙 Dark/Light Theme** — One-tap theme switching
- **🕐 Scan History** — Automatically saves recent lookups for quick access

---

## 🏗️ System Architecture

```
User Input → YOLO26n Detection → MedBERT v5 + ChromaDB RAG → LLM → Education Response + Citation
```

| Component | Technology |
|-----------|-----------|
| Detection | YOLO26n (Ultralytics), 15 drug classes, mAP50: 99% |
| Embedding | MedBERT v5 (Contrastive Learning, Triplet Loss) |
| Vector DB | ChromaDB (150 chunks, section-based, cosine similarity) |
| LLM | Ollama qwen2.5:1.5b (GPU) / Groq API Llama 3.1 8B (fallback) |
| Backend | FastAPI on Google Colab + ngrok (static domain) |
| Frontend | React Native (Expo Go) · Web (HTML/JS) · iOS (SwiftUI) |

---

## 📱 Supported Drugs (15 Classes)

| Drug | Chinese Name | Category |
|------|-------------|----------|
| Aspirin | 阿斯匹靈 | 預防血栓 |
| Concor | 康肯 | 降血壓 |
| Eliquis | 艾必克凝 | 抗凝血 |
| Esidrex | 艾思瑞 | 利尿劑 |
| Eveness | 脈優 | 降血壓 |
| Fixuric | 福避痛 | 降尿酸 |
| Fusix | 服利血 | 利尿劑 |
| Glucophage XR | 庫魯化 | 降血糖 |
| Natrilix SR | 鈉催離 | 利尿劑 |
| Panadol | 普拿疼 | 止痛退燒 |
| Physiotens | 飛速停 | 降血壓 |
| Plavix | 保栓通 | 抗血小板 |
| Sorbitrate | 硝化甘油 | 心絞痛 |
| Xyzal | 驅異樂 | 抗過敏 |
| Zyloric | 乳利 | 降尿酸 |

---

## 📂 Project Structure

```
MediSnap/
├── backend/
│   ├── inference.py          # RAG + LLM inference logic
│   ├── main.py               # FastAPI server
│   └── requirements.txt      # Python dependencies
├── frontend/
│   ├── expo/
│   │   ├── App.js            # Expo Go React Native app
│   │   ├── app.json          # Expo config
│   │   └── package.json
│   └── web/
│       └── medisnap_web.html # Single-file web app
├── training/
│   ├── train_yolo26.py       # YOLO26n training script
│   ├── evaluate.py           # YOLO model evaluation
│   ├── predict.py            # YOLO prediction
│   ├── step1.py              # MedBERT MLM pre-training
│   ├── step2_medbert_contrastive.py  # Contrastive learning
│   └── step3_rebuild_chromadb.py     # ChromaDB rebuild
├── docs/
│   └── architecture_overview.png
├── .gitignore
└── README.md
```

---

## 🚀 Getting Started

### Prerequisites

- Google Colab (with GPU recommended)
- Node.js 18+
- Expo Go app on iOS/Android
- ngrok account (free tier)

### 1. Backend Setup (Google Colab)

1. Open the Colab notebook
2. Run Cell 0 (numpy downgrade) → Restart session
3. Run all cells from Cell 1 onwards
4. Note the ngrok URL from Cell 9

### 2. Frontend Setup (Expo Go)

```bash
cd frontend/expo
npm install

# Fix ngrok binary (required each time)
mkdir -p node_modules/@expo/ngrok/bin
cp $(which ngrok) node_modules/@expo/ngrok/bin/ngrok
chmod +x node_modules/@expo/ngrok/bin/ngrok

# Start with tunnel
NGROK_AUTHTOKEN=<your_token> npx expo start --tunnel
```

Scan the QR code with iPhone Camera → Opens in Expo Go.

### 3. Frontend Setup (Web)

The web version is served directly by FastAPI. Open the ngrok URL in any browser.

---

## 🔌 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/health` | Health check |
| `POST` | `/analyze` | Image upload → YOLO detection → RAG → LLM response |
| `POST` | `/chat` | Follow-up Q&A with `is_followup` flag |
| `POST` | `/search` | Fuzzy drug name search |

### Example: Analyze a pill image

```bash
curl -X POST https://your-ngrok-url.dev/analyze \
  -F "image=@pill_photo.jpg" \
  -F "question=這顆藥是什麼？"
```

Response:
```json
{
  "drug_name": "保栓通膜衣錠 75 毫克 / Plavix / Clopidogrel",
  "confidence": 0.95,
  "answer": "【適應症】預防心肌梗塞...",
  "citation": "[{\"permit_no\": \"衛署藥輸字第...\"}]",
  "warning": "本資訊僅供衛教參考，非診斷依據。"
}
```

---

## 🛡️ Safety Mechanisms

- **Low confidence rejection** — Confidence < 0.5 returns "unable to identify"
- **Source citation** — Every response includes TFDA/FDA permit number
- **Strict RAG grounding** — No fabrication; missing info triggers disclaimer
- **Medical disclaimer** — All responses include non-diagnostic warning

---

## 👥 Team & Contributions

| Member | Role |
|--------|------|
| **Yi-Ting Hao** | APP Development (Expo Go + Web + SwiftUI), User Story, API Integration, Drug Database Feature |
| Fanny | Detection & Segmentation (YOLO26n training & evaluation) |
| Momo | RAG (MedBERT training, ChromaDB), LLM Integration, VLM (Qwen2.5-VL + LoRA) |

---

## 📊 Model Performance

### YOLO26n Detection
| Metric | Score |
|--------|-------|
| mAP50 | 99.0% |
| mAP50-95 | 97.0% |
| Precision | 99.3% |
| Recall | 98.1% |

### MedBERT v5 Embedding (Contrastive)
| Metric | Score |
|--------|-------|
| Same-section similarity | 0.869 |
| Cross-section similarity | -0.041 |
| Separation gap | +0.910 |

### RAG vs Pure LLM
| Method | Key Info Hit Rate |
|--------|------------------|
| Pure LLM (no RAG) | 17% (2/12) |
| RAG + LLM | **100% (12/12)** |

---

## 📄 License

This project is for academic purposes only. Medical information provided by this system is for educational reference only and should not be used as a substitute for professional medical advice.

---

## 🔗 Links

- **Live Demo**: https://slangily-unmomentous-fredricka.ngrok-free.dev/ (requires Colab backend running)
- **Presentation**: See `docs/` folder
