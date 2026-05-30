import cv2
import numpy as np
from typing import List, Dict, Tuple
import json
import os


class StoneDetector:
    def __init__(self):
        self.min_stone_area = 500
        self.max_stone_area = 50000
        
    def load_image(self, image_path: str) -> np.ndarray:
        img = cv2.imread(image_path)
        if img is None:
            raise ValueError(f"无法加载图片: {image_path}")
        return img
    
    def preprocess_image(self, img: np.ndarray) -> np.ndarray:
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        blurred = cv2.GaussianBlur(gray, (5, 5), 0)
        clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
        enhanced = clahe.apply(blurred)
        return enhanced
    
    def detect_stones(self, img: np.ndarray) -> List[Dict]:
        preprocessed = self.preprocess_image(img)
        
        edges = cv2.Canny(preprocessed, 30, 100)
        
        kernel = np.ones((3, 3), np.uint8)
        edges = cv2.morphologyEx(edges, cv2.MORPH_CLOSE, kernel)
        edges = cv2.dilate(edges, kernel, iterations=1)
        
        contours, _ = cv2.findContours(edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        
        stones = []
        img_height, img_width = img.shape[:2]
        
        for idx, contour in enumerate(contours):
            area = cv2.contourArea(contour)
            
            if area < self.min_stone_area or area > self.max_stone_area:
                continue
                
            x, y, w, h = cv2.boundingRect(contour)
            
            drag_coeff = self._calculate_drag_coefficient(contour)
            
            blocked_area = self._calculate_blocked_area(contour, w, h)
            
            epsilon = 0.01 * cv2.arcLength(contour, True)
            approx = cv2.approxPolyDP(contour, epsilon, True)
            contour_points = [[float(p[0][0]), float(p[0][1])] for p in approx]
            
            stone = {
                "id": f"stone_{idx}",
                "x": float(x),
                "y": float(y),
                "width": float(w),
                "height": float(h),
                "area": float(area),
                "dragCoefficient": drag_coeff,
                "blockedArea": blocked_area,
                "contour": contour_points
            }
            stones.append(stone)
        
        stones = self._filter_overlapping_stones(stones)
        
        return stones
    
    def _calculate_drag_coefficient(self, contour) -> float:
        area = cv2.contourArea(contour)
        perimeter = cv2.arcLength(contour, True)
        
        if perimeter == 0:
            return 1.0
        
        circularity = 4 * np.pi * area / (perimeter * perimeter)
        
        if circularity > 0.8:
            cd = 0.47
        elif circularity > 0.5:
            cd = 0.8
        elif circularity > 0.3:
            cd = 1.2
        else:
            cd = 1.8
        
        hull = cv2.convexHull(contour)
        hull_area = cv2.contourArea(hull)
        if hull_area > 0:
            solidity = area / hull_area
            cd *= (1 + (1 - solidity) * 0.5)
        
        return min(max(cd, 0.3), 2.5)
    
    def _calculate_blocked_area(self, contour, width: int, height: int) -> float:
        area = cv2.contourArea(contour)
        
        rect_area = width * height
        
        fill_ratio = area / rect_area if rect_area > 0 else 0
        
        blocked_area = area * (0.6 + fill_ratio * 0.4)
        
        return float(blocked_area)
    
    def _filter_overlapping_stones(self, stones: List[Dict], overlap_threshold: float = 0.3) -> List[Dict]:
        if not stones:
            return []
        
        stones_sorted = sorted(stones, key=lambda s: s['area'], reverse=True)
        filtered = []
        
        for stone in stones_sorted:
            overlap = False
            for f in filtered:
                iou = self._calculate_iou(stone, f)
                if iou > overlap_threshold:
                    overlap = True
                    break
            if not overlap:
                filtered.append(stone)
        
        return filtered
    
    def _calculate_iou(self, stone1: Dict, stone2: Dict) -> float:
        x1 = max(stone1['x'], stone2['x'])
        y1 = max(stone1['y'], stone2['y'])
        x2 = min(stone1['x'] + stone1['width'], stone2['x'] + stone2['width'])
        y2 = min(stone1['y'] + stone1['height'], stone2['y'] + stone2['height'])
        
        if x2 <= x1 or y2 <= y1:
            return 0.0
        
        intersection = (x2 - x1) * (y2 - y1)
        union = stone1['area'] + stone2['area'] - intersection
        
        return intersection / union if union > 0 else 0
    
    def analyze_image(self, image_path: str) -> Dict:
        img = self.load_image(image_path)
        img_height, img_width = img.shape[:2]
        
        stones = self.detect_stones(img)
        
        result = {
            "stones": stones,
            "tankDimensions": {
                "width": float(img_width),
                "height": float(img_height)
            },
            "imageWidth": img_width,
            "imageHeight": img_height
        }
        
        return result
    
    def visualize_stones(self, image_path: str, output_path: str) -> np.ndarray:
        img = self.load_image(image_path)
        stones = self.detect_stones(img)
        
        vis_img = img.copy()
        
        for stone in stones:
            contour = np.array(stone['contour'], dtype=np.int32).reshape((-1, 1, 2))
            cv2.drawContours(vis_img, [contour], 0, (0, 255, 0), 2)
            
            x, y = int(stone['x']), int(stone['y'])
            cv2.putText(vis_img, f"Cd={stone['dragCoefficient']:.2f}", 
                       (x, y - 10), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 255, 0), 1)
            cv2.putText(vis_img, f"A={stone['blockedArea']:.0f}", 
                       (x, y + 15), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 0, 0), 1)
        
        cv2.imwrite(output_path, vis_img)
        return vis_img


if __name__ == "__main__":
    detector = StoneDetector()
    
    sample_img = np.zeros((600, 800, 3), dtype=np.uint8)
    sample_img[:] = (100, 150, 200)
    
    cv2.circle(sample_img, (200, 300), 80, (80, 80, 80), -1)
    cv2.ellipse(sample_img, (500, 250), (100, 60), 30, 0, 360, (60, 60, 60), -1)
    cv2.rectangle(sample_img, (350, 400), (480, 520), (70, 70, 70), -1)
    
    sample_path = "/tmp/sample_tank.png"
    cv2.imwrite(sample_path, sample_img)
    
    result = detector.analyze_image(sample_path)
    print(json.dumps(result, indent=2, ensure_ascii=False))
    
    detector.visualize_stones(sample_path, "/tmp/result.png")
    print("可视化结果已保存到 /tmp/result.png")
