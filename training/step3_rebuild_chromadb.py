# rebuild_chromadb.py
# 用 v5 Contrastive 模型重建 ChromaDB

import json
import os
import torch
import chromadb
from transformers import BertTokenizer, BertModel
import torch.nn.functional as F

# ==================== 設定區 ====================
MODEL_PATH    = r'C:\Users\user\Desktop\AIProject\medbert-pharma-v5-contrastive'
CHUNKS_FOLDER = r'C:\Users\user\Desktop\AIProject\RAGchunks'
CHROMA_DB_DIR = r'C:\Users\user\Desktop\AIProject\chromadb_store_v5'  # 新目錄，保留舊的
COLLECTION_NAME = 'pharma_chunks'
MAX_LENGTH    = 256
# ================================================

device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
print(f"使用裝置：{device}")

# ── 載入 v5 模型 ──
print(f"載入 v5 模型：{MODEL_PATH}")
tokenizer = BertTokenizer.from_pretrained(MODEL_PATH)
embed_model = BertModel.from_pretrained(MODEL_PATH).to(device)
embed_model.eval()
print("✅ 模型載入完成")

def get_embedding(text):
    inputs = tokenizer(
        text, return_tensors='pt',
        max_length=MAX_LENGTH, truncation=True, padding='max_length'
    ).to(device)
    with torch.no_grad():
        outputs = embed_model(**inputs)
    cls_emb = outputs.last_hidden_state[:, 0, :]
    cls_emb = F.normalize(cls_emb, p=2, dim=1)
    return cls_emb.squeeze().cpu().numpy().tolist()

# ── 載入所有 chunks ──
all_chunks = []
for filename in os.listdir(CHUNKS_FOLDER):
    if not filename.endswith('.json'):
        continue
    with open(os.path.join(CHUNKS_FOLDER, filename), 'r', encoding='utf-8') as f:
        chunks = json.load(f)
        all_chunks.extend(chunks)
    print(f"✅ 載入：{filename}，共 {len(chunks)} 個 chunks")

print(f"\n總共 {len(all_chunks)} 個 chunks 需要建立 embedding")

# ── 建立新的 ChromaDB ──
chroma_client = chromadb.PersistentClient(path=CHROMA_DB_DIR)

# 如果已存在就刪掉重建
try:
    chroma_client.delete_collection(COLLECTION_NAME)
    print("🗑️  舊 collection 已清除")
except:
    pass

collection = chroma_client.create_collection(
    name=COLLECTION_NAME,
    metadata={"hnsw:space": "cosine"}
)
print(f"✅ 新 collection 建立完成")

# ── 批次寫入 ──
BATCH_SIZE = 32
total = len(all_chunks)

for i in range(0, total, BATCH_SIZE):
    batch = all_chunks[i:i+BATCH_SIZE]

    ids        = []
    embeddings = []
    documents  = []
    metadatas  = []

    for j, chunk in enumerate(batch):
        chunk_id  = f"chunk_{i+j:04d}"
        content   = chunk.get('content', '').strip()
        metadata  = chunk.get('metadata', {})

        # 相容不同 JSON 格式
        if not metadata:
            metadata = {
                'drug_name': chunk.get('drug_name', '未知'),
                'section':   chunk.get('section', '未知'),
                'source':    chunk.get('source', '未知'),
                'priority':  chunk.get('priority', 'normal'),
            }

        if not content:
            continue

        emb = get_embedding(content)

        ids.append(chunk_id)
        embeddings.append(emb)
        documents.append(content)
        metadatas.append(metadata)

    collection.add(
        ids=ids,
        embeddings=embeddings,
        documents=documents,
        metadatas=metadatas
    )

    progress = min(i + BATCH_SIZE, total)
    print(f"  進度：{progress}/{total} ({progress/total*100:.1f}%)")

print(f"\n✅ ChromaDB v5 建立完成！共 {collection.count()} 筆")
print(f"📁 儲存位置：{CHROMA_DB_DIR}")

# ── 快速驗證檢索 ──
print("\n" + "="*50)
print("🧪 快速驗證檢索")
print("="*50)

test_queries = [
    ("癲妥錠的禁忌症",      "contraindications"),
    ("服藥後出現頭暈嘔吐",  "adverse_effects"),
    ("每日建議劑量",        "dosage"),
]

for query, expected_section in test_queries:
    query_emb = get_embedding(query)
    results = collection.query(
        query_embeddings=[query_emb],
        n_results=3,
        include=['documents', 'metadatas', 'distances']
    )
    print(f"\n查詢：「{query}」（期望 section：{expected_section}）")
    for doc, meta, dist in zip(
        results['documents'][0],
        results['metadatas'][0],
        results['distances'][0]
    ):
        hit = "✅" if meta.get('section') == expected_section else "❌"
        print(f"  {hit} [{meta.get('drug_name')}][{meta.get('section')}] "
              f"dist={dist:.4f} | {doc[:40]}...")