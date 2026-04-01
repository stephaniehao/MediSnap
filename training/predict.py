from ultralytics import YOLO

# 載入訓練好的模型
model = YOLO("/Users/fannyluan/Desktop/StandCode/runs/pill_detection/weights/best.pt")

# 預測 test 資料夾的圖片
results = model.predict(
    source="/Users/fannyluan/Desktop/StandCode/pill_detection_v43/test/images",
    conf=0.5,  # 信心度門檻，低於 0.5 不顯示
    save=True,  # 儲存結果圖片
    save_txt=True,  # 儲存結果 txt
    project="/Users/fannyluan/Desktop/StandCode/runs",
    name="pill_predict",
)

print("預測完成！結果存在：/Users/fannyluan/Desktop/StandCode/runs/pill_predict")
