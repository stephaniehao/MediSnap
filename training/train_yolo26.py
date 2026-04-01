from ultralytics import YOLO

# 載入 YOLO26 預訓練模型
model = YOLO("yolo26n.pt")

# 開始訓練
results = model.train(
    data="/Users/fannyluan/Desktop/StandCode/pill_detection_v43/data.yaml",
    epochs=50,
    imgsz=640,
    batch=16,
    device="mps",
    project="/Users/fannyluan/Desktop/StandCode/runs",
    name="pill_yolo26n",
    patience=10,
    save=True,
    plots=True,
)

print("訓練完成！模型存在：", results.save_dir)
