from ultralytics import YOLO


model = YOLO("/Users/fannyluan/Desktop/StandCode/runs/pill_yolo26n/weights/best.pt")

metrics = model.val(
    data="/Users/fannyluan/Desktop/StandCode/pill_detection_v43/data.yaml",
    split="test",
    conf=0.5,
    iou=0.5,
    project="/Users/fannyluan/Desktop/StandCode/runs",
    name="pill_eval_s",  # 改名避免蓋掉之前的結果
    plots=True,
)

print("\n========== 評估結果 ==========")
print("mAP50:      {:.4f}".format(metrics.box.map50))
print("mAP50-95:   {:.4f}".format(metrics.box.map))
print("Precision:  {:.4f}".format(metrics.box.mp))
print("Recall:     {:.4f}".format(metrics.box.mr))

print("\n每個 class 的結果：")
for i, (name, ap) in enumerate(zip(metrics.names.values(), metrics.box.ap)):
    print("  {} : AP50 = {:.4f}".format(name, ap))
