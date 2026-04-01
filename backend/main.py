
from fastapi import FastAPI, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from inference import query_rag_llm, detect_drug, collection
import json
import os

app = FastAPI(title="MediSnap API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/", response_class=HTMLResponse)
async def serve_web_app():
    web_path = "/content/medisnap_web.html"
    if os.path.exists(web_path):
        with open(web_path, "r", encoding="utf-8") as f:
            return HTMLResponse(content=f.read())
    return HTMLResponse(content="<h1>MediSnap Web App not found</h1>")

@app.get("/health")
async def health_check():
    return {"status": "ok", "message": "MediSnap API is running on Colab"}

@app.post("/analyze")
async def analyze_pill(
    image: UploadFile = File(...),
    question: str = Form(default="這顆藥是什麼？有什麼副作用和注意事項？")
):
    image_bytes = await image.read()
    drug_name, confidence = detect_drug(image_bytes)

    if drug_name == "未知藥品" or confidence < 0.5:
        return {
            "drug_name": "無法辨識",
            "confidence": confidence,
            "answer": "很抱歉，系統無法辨識這顆藥品。請重新拍攝或諮詢藥師。",
            "citation": "[]",
            "warning": "本系統僅供參考，無法辨識時請諮詢專業藥師"
        }

    result = query_rag_llm(drug_name, question, is_followup=False)
    return {
        "drug_name": result["drug_name"],
        "confidence": confidence,
        "answer": result["answer"],
        "citation": json.dumps(result["sources"], ensure_ascii=False),
        "warning": "本資訊非診斷，請諮詢專業人員"
    }

@app.post("/chat")
async def chat_with_ai(
    drug_name: str = Form(...),
    question: str = Form(...),
    is_followup: str = Form(default="true")
):
    print(f"📡 /chat 收到: drug_name='{drug_name}', question='{question}', is_followup='{is_followup}'")
    followup = is_followup.lower() in ("true", "1", "yes")
    result = query_rag_llm(drug_name, question, is_followup=followup)
    return {
        "drug_name": result["drug_name"],
        "answer": result["answer"],
        "citation": json.dumps(result["sources"], ensure_ascii=False),
        "warning": "本資訊非診斷，請諮詢專業人員"
    }

@app.post("/search")
async def search_drug(
    keyword: str = Form(...)
):
    if len(keyword.strip()) < 2:
        return {"results": []}
    text = keyword.strip()
    try:
        all_data = collection.get(include=["metadatas"])
        seen = set()
        results = []
        for meta in all_data["metadatas"]:
            dn = meta.get("drug_name", "")
            bn = meta.get("brand_name", "")
            gn = meta.get("generic_name", "")
            if (text in dn or text in bn or text.lower() in bn.lower()
                or text in gn or text.lower() in gn.lower()):
                key = f"{dn}|{bn}|{gn}"
                if key not in seen:
                    seen.add(key)
                    results.append({
                        "drug_name": dn,
                        "brand_name": bn,
                        "generic_name": gn,
                        "display": " / ".join(filter(None, [dn, bn, gn]))
                    })
        return {"results": results}
    except Exception as e:
        return {"results": [], "error": str(e)}