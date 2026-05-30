from flask import Flask, request, jsonify, send_file
from flask_cors import CORS
import numpy as np
import cv2
import os
import tempfile
from stone_detector import StoneDetector

app = Flask(__name__)
CORS(app)

detector = StoneDetector()

UPLOAD_FOLDER = tempfile.mkdtemp()
os.makedirs(UPLOAD_FOLDER, exist_ok=True)


@app.route('/health', methods=['GET'])
def health_check():
    return jsonify({"status": "ok", "service": "loach-cv"})


@app.route('/analyze', methods=['POST'])
def analyze_image():
    if 'image' not in request.files:
        return jsonify({"error": "没有上传图片"}), 400
    
    file = request.files['image']
    if file.filename == '':
        return jsonify({"error": "文件名不能为空"}), 400
    
    try:
        filepath = os.path.join(UPLOAD_FOLDER, file.filename)
        file.save(filepath)
        
        result = detector.analyze_image(filepath)
        
        os.remove(filepath)
        
        return jsonify(result)
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/visualize', methods=['POST'])
def visualize_analysis():
    if 'image' not in request.files:
        return jsonify({"error": "没有上传图片"}), 400
    
    file = request.files['image']
    if file.filename == '':
        return jsonify({"error": "文件名不能为空"}), 400
    
    try:
        filepath = os.path.join(UPLOAD_FOLDER, file.filename)
        file.save(filepath)
        
        output_path = os.path.join(UPLOAD_FOLDER, "vis_" + file.filename)
        detector.visualize_stones(filepath, output_path)
        
        result = detector.analyze_image(filepath)
        
        os.remove(filepath)
        
        return send_file(output_path, mimetype='image/png')
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/demo', methods=['GET'])
def demo_analysis():
    try:
        sample_img = np.zeros((600, 800, 3), dtype=np.uint8)
        sample_img[:] = (100, 150, 200)
        
        cv2.circle(sample_img, (200, 300), 80, (80, 80, 80), -1)
        cv2.ellipse(sample_img, (500, 250), (100, 60), 30, 0, 360, (60, 60, 60), -1)
        cv2.rectangle(sample_img, (350, 400), (480, 520), (70, 70, 70), -1)
        
        sample_path = os.path.join(UPLOAD_FOLDER, "demo_tank.png")
        cv2.imwrite(sample_path, sample_img)
        
        result = detector.analyze_image(sample_path)
        os.remove(sample_path)
        
        return jsonify(result)
    except Exception as e:
        return jsonify({"error": str(e)}), 500


if __name__ == '__main__':
    print("Loach CV 服务启动中...")
    print(f"上传目录: {UPLOAD_FOLDER}")
    app.run(host='0.0.0.0', port=5001, debug=True)
