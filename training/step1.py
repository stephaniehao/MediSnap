# -*- coding: utf-8 -*-
import json
import os
import re
import torch
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

from transformers import (
    BertTokenizer, BertForMaskedLM, BertModel,
    TrainingArguments, Trainer, DataCollatorForLanguageModeling
)
from transformers.integrations import TensorBoardCallback
from torch.utils.data import Dataset

#v4c改了embedding tool ,多了tensor動態查詢,test題目難度變高
# ─────────────────────────────────────────
# 1. 載入所有 RAG chunks
# ─────────────────────────────────────────
folder = r'C:\Users\user\Desktop\AIProject\RAGchunks'
all_chunks = []

for filename in os.listdir(folder):
    if filename.endswith('.json'):
        filepath = os.path.join(folder, filename)
        with open(filepath, 'r', encoding='utf-8') as f:
            chunks = json.load(f)
            all_chunks.extend(chunks)
        print(f"✅ 載入：{filename}，共 {len(chunks)} 個 chunks")

print(f"\n總共載入：{len(all_chunks)} 個 chunks")

# ─────────────────────────────────────────
# 2. 切割句子 → train.txt
# ─────────────────────────────────────────
def split_into_sentences(text):
    sentences = re.split(r'(?<=[。！？\.!?])', text)
    sentences = [s.strip() for s in sentences if len(s.strip()) >= 10]
    return sentences

output_path = r'C:\Users\user\Desktop\AIProject\train.txt'
all_sentences = []

with open(output_path, 'w', encoding='utf-8') as f:
    for chunk in all_chunks:
        sentences = split_into_sentences(chunk["content"])
        for sent in sentences:
            f.write(sent.strip() + '\n\n')
            all_sentences.append(sent)

print(f"✅ 原本：{len(all_chunks)} 個 chunks")
print(f"✅ 切割後：{len(all_sentences)} 個句子")

# ─────────────────────────────────────────
# 3. 載入 MedBERT
# ─────────────────────────────────────────
tokenizer = BertTokenizer.from_pretrained("trueto/medbert-base-wwm-chinese")
model = BertForMaskedLM.from_pretrained("trueto/medbert-base-wwm-chinese")

print("✅ 載入完成！")
print(f"模型參數數量：{model.num_parameters():,}")
print("GPU 可用：", torch.cuda.is_available())

# ─────────────────────────────────────────
# 4. Dataset
# ─────────────────────────────────────────
class PharmDataset(Dataset):
    def __init__(self, tokenizer, file_path, max_length=256):
        self.examples = []
        with open(file_path, 'r', encoding='utf-8') as f:
            lines = [line.strip() for line in f if line.strip()]
        print(f"總共 {len(lines)} 行文字")
        for line in lines:
            encoding = tokenizer(
                line,
                max_length=max_length,
                truncation=True,
                padding='max_length',
                return_tensors='pt'
            )
            self.examples.append({
                'input_ids': encoding['input_ids'].squeeze(),
                'attention_mask': encoding['attention_mask'].squeeze()
            })

    def __len__(self):
        return len(self.examples)

    def __getitem__(self, idx):
        return self.examples[idx]


# ─────────────────────────────────────────
# 5. Embedding 工具（改用 [CLS] token）
# ─────────────────────────────────────────
def get_embedding(text):
    inputs = tokenizer(
        text,
        return_tensors='pt',
        max_length=256,
        truncation=True,
        padding='max_length'
    ).to('cuda')

    with torch.no_grad():
        outputs = embed_model(**inputs)

    # ── 改用 [CLS] token（第0個位置）取代 mean pooling ──
    cls_embedding = outputs.last_hidden_state[:, 0, :]  # shape: (1, 768)

    # L2 normalize（讓 cosine similarity 更穩定）
    cls_embedding = torch.nn.functional.normalize(cls_embedding, p=2, dim=1)

    return cls_embedding.squeeze().cpu().numpy()

def cosine_similarity(a, b):
    return np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b))
# ─────────────────────────────────────────
# 6. 自訂 Callback：額外記錄 loss list（用於畫圖）
# ─────────────────────────────────────────
from transformers import TrainerCallback

class LossRecorderCallback(TrainerCallback):
    """訓練過程中收集 loss，供事後畫 PNG 用"""
    def __init__(self):
        self.loss_history = []   # [(step, loss), ...]

    def on_log(self, args, state, control, logs=None, **kwargs):
        if logs and "loss" in logs:
            self.loss_history.append((state.global_step, logs["loss"]))

# ─────────────────────────────────────────
# 7. 訓練設定（v4c + TensorBoard）
# ─────────────────────────────────────────
LOG_DIR   = r'C:\Users\user\Desktop\AIProject\runs\medbert-v4c'
SAVE_DIR  = r'C:\Users\user\Desktop\AIProject\medbert-pharma-test'
FINAL_DIR = r'C:\Users\user\Desktop\AIProject\medbert-pharma-v4c-test'
CURVE_PNG = r'C:\Users\user\Desktop\AIProject\training_curve_v4c.png'

dataset_v4 = PharmDataset(
    tokenizer=tokenizer,
    file_path=output_path,
    max_length=256
)

training_args_v4 = TrainingArguments(
    output_dir=SAVE_DIR,
    num_train_epochs=10,
    per_device_train_batch_size=24,

    # ── TensorBoard ──────────────────────────
    report_to="tensorboard",          # 輸出到 TensorBoard
    logging_dir=LOG_DIR,              # TensorBoard event files 存放位置
    logging_strategy="steps",
    logging_steps=50,                 # 每 50 steps 記錄一次（比原 500 細緻）
    # ─────────────────────────────────────────

    save_steps=200,
    save_total_limit=2,
)

data_collator_v4 = DataCollatorForLanguageModeling(
    tokenizer=tokenizer,
    mlm=True,
    mlm_probability=0.20
)

loss_recorder = LossRecorderCallback()

trainer_v4 = Trainer(
    model=model,
    args=training_args_v4,
    data_collator=data_collator_v4,
    train_dataset=dataset_v4,
    callbacks=[loss_recorder],        # 加入自訂 callback
)

total_steps = len(dataset_v4) // training_args_v4.per_device_train_batch_size * training_args_v4.num_train_epochs
print(f"總訓練步數：{total_steps}")
print(f"📊 TensorBoard logs → {LOG_DIR}")
print("🚀 開始訓練 v4c...")

trainer_v4.train()
print("✅ 訓練完成！")

# ─────────────────────────────────────────
# 8. 儲存模型
# ─────────────────────────────────────────
model.save_pretrained(FINAL_DIR)
tokenizer.save_pretrained(FINAL_DIR)
print(f"✅ 模型已儲存：{FINAL_DIR}")

# ─────────────────────────────────────────
# 9. 畫 Training Curve PNG
# ─────────────────────────────────────────
if loss_recorder.loss_history:
    steps, losses = zip(*loss_recorder.loss_history)

    fig, ax = plt.subplots(figsize=(12, 5))
    ax.plot(steps, losses, color='steelblue', linewidth=1.5, label='Train Loss (MLM)')
    ax.set_xlabel('Steps', fontsize=12)
    ax.set_ylabel('Loss', fontsize=12)
    ax.set_title('MedBERT v4c — Training Curve\n(epochs=80, max_length=256, mlm_prob=0.20)',
                 fontsize=13)
    ax.legend(fontsize=11)
    ax.grid(True, linestyle='--', alpha=0.5)

    # 標記最低 loss
    min_idx = int(np.argmin(losses))
    ax.annotate(f'min={losses[min_idx]:.4f}',
                xy=(steps[min_idx], losses[min_idx]),
                xytext=(steps[min_idx], losses[min_idx] + 0.05),
                arrowprops=dict(arrowstyle='->', color='red'),
                color='red', fontsize=10)

    plt.tight_layout()
    plt.savefig(CURVE_PNG, dpi=150)
    plt.close()
    print(f"📈 Training curve PNG 已儲存：{CURVE_PNG}")
else:
    print("⚠️  沒有收集到 loss 紀錄，請確認 logging_steps 設定。")

# ─────────────────────────────────────────
# 10. 提示如何開啟 TensorBoard
# ─────────────────────────────────────────
print("\n" + "="*50)
print("📊 在終端機執行以下指令開啟 TensorBoard：")
print(f"   tensorboard --logdir \"{LOG_DIR}\"")
print("   然後瀏覽器開啟 http://localhost:6006")
print("="*50)

# ─────────────────────────────────────────
# ─────────────────────────────────────────
# 11. Embedding 測試（強化版）
# ─────────────────────────────────────────
embed_model = BertModel.from_pretrained(FINAL_DIR).to('cuda')
embed_model.eval()

print("\n" + "="*60)
print("🧪 MedBERT Embedding 強化測試")
print("="*60)

# ── 測試組 1：原始基準（簡單版，應該都過）──
print("\n📌 測試組 1：基準測試（語意差距明顯）")
t1a = get_embedding("頭暈、嗜睡、共濟失調、複視、噁心、嘔吐")
t1b = get_embedding("服藥後出現頭暈嘔吐皮膚起疹")
t1c = get_embedding("用於癲癇症大發作小發作混合型治療")
t1d = get_embedding("今天天氣很好適合出門散步")
print(f"  副作用 vs 相關副作用  （應最高 >0.90）：{cosine_similarity(t1a, t1b):.4f}")
print(f"  副作用 vs 適應症      （應中等 ~0.70）：{cosine_similarity(t1a, t1c):.4f}")
print(f"  副作用 vs 天氣        （應最低 <0.50）：{cosine_similarity(t1a, t1d):.4f}")

# ── 測試組 2：禁忌症 vs 適應症（臨床意義相反，但用詞相近）──
print("\n📌 測試組 2：禁忌症 vs 適應症（用詞相近但意義相反）")
t2a = get_embedding("本藥禁用於對 Aspirin 或其他非類固醇消炎藥過敏者")
t2b = get_embedding("本藥禁用於嚴重肝功能不全或活動性肝臟疾病患者")
t2c = get_embedding("本藥適用於輕度至中度疼痛及發炎症狀之治療")
t2d = get_embedding("本藥適用於預防心肌梗塞及缺血性腦中風之復發")
print(f"  禁忌症 vs 禁忌症      （應最高 >0.90）：{cosine_similarity(t2a, t2b):.4f}")
print(f"  適應症 vs 適應症      （應最高 >0.90）：{cosine_similarity(t2c, t2d):.4f}")
print(f"  禁忌症 vs 適應症      （應明顯低）    ：{cosine_similarity(t2a, t2c):.4f}")
print(f"  禁忌症 vs 適應症      （應明顯低）    ：{cosine_similarity(t2b, t2d):.4f}")

# ── 測試組 3：相似副作用，不同嚴重程度（最難）──
print("\n📌 測試組 3：相似副作用，不同嚴重程度（最難）")
t3a = get_embedding("可能出現輕微頭痛及短暫性頭暈，通常無需停藥")
t3b = get_embedding("出現嚴重頭痛、視力模糊、意識障礙時應立即停藥就醫")
t3c = get_embedding("偶有噁心、腸胃不適，飯後服用可改善症狀")
t3d = get_embedding("嚴重肝毒性、黃疸、腹痛，應立即停藥並緊急就醫")
print(f"  輕微副作用 vs 嚴重副作用  （應可區分）：{cosine_similarity(t3a, t3b):.4f}")
print(f"  腸胃副作用 vs 肝毒性副作用（應可區分）：{cosine_similarity(t3c, t3d):.4f}")
print(f"  輕微頭痛 vs 輕微腸胃      （應相近）  ：{cosine_similarity(t3a, t3c):.4f}")
print(f"  嚴重神經 vs 嚴重肝臟      （應相近）  ：{cosine_similarity(t3b, t3d):.4f}")

# ── 測試組 4：藥物交互作用 vs 副作用（臨床語境相近）──
print("\n📌 測試組 4：交互作用 vs 副作用（臨床語境相近，最考驗模型）")
t4a = get_embedding("與 Warfarin 併用可能增加出血風險，需監測 INR 值")
t4b = get_embedding("與 Digoxin 併用可能使其血中濃度上升，需監測心律")
t4c = get_embedding("服藥後可能出現不正常出血、瘀青或傷口不易癒合")
t4d = get_embedding("可能引起心跳過速、心悸或心律不整等心臟副作用")
print(f"  交互作用 vs 交互作用  （應最高）：{cosine_similarity(t4a, t4b):.4f}")
print(f"  副作用   vs 副作用    （應最高）：{cosine_similarity(t4c, t4d):.4f}")
print(f"  出血交互 vs 出血副作用（應中等，難題）：{cosine_similarity(t4a, t4c):.4f}")
print(f"  心律交互 vs 心臟副作用（應中等，難題）：{cosine_similarity(t4b, t4d):.4f}")

# ── 測試組 5：台灣仿單特有句型（最貼近實際應用）──
print("\n📌 測試組 5：台灣仿單真實句型（最貼近 RAG 實際應用場景）")
t5a = get_embedding("本藥不得與單胺氧化酶抑制劑（MAOI）併用或於停用後14天內使用")
t5b = get_embedding("服用本藥期間請勿飲酒，酒精會加重中樞神經抑制作用")
t5c = get_embedding("孕婦及哺乳中婦女應避免使用本藥，除非醫師認為必要")
t5d = get_embedding("腎功能不全患者（肌酸酐清除率低於30 mL/min）應減量使用")
t5e = get_embedding("今天台北天氣晴朗，適合外出運動")
print(f"  MAOI 警語   vs 飲酒警語    （應相近，同為警語）：{cosine_similarity(t5a, t5b):.4f}")
print(f"  懷孕警語    vs 腎功能警語  （應相近，同為警語）：{cosine_similarity(t5c, t5d):.4f}")
print(f"  MAOI 警語   vs 懷孕警語    （應中等）          ：{cosine_similarity(t5a, t5c):.4f}")
print(f"  仿單警語    vs 天氣        （應最低 <0.50）     ：{cosine_similarity(t5a, t5e):.4f}")

# ── 總結評分 ──
print("\n" + "="*60)
print("📊 評分標準：")
print("  組1 基準：全部通過才算模型正常運作")
print("  組2 禁忌/適應：差距 >0.10 代表模型有學到臨床語境")
print("  組3 嚴重程度：輕微 vs 嚴重能區分代表模型有學到警示詞")
print("  組4 交互/副作用：最難，差距 >0.05 代表優秀")
print("  組5 仿單句型：警語間相似度高、與無關文字差距大為佳")
print("="*60)