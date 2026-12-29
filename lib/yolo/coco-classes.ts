export const COCO_CLASSES: readonly string[] = [
  "person",
  "bicycle",
  "car",
  "motorcycle",
  "airplane",
  "bus",
  "train",
  "truck",
  "boat",
  "traffic light",
  "fire hydrant",
  "stop sign",
  "parking meter",
  "bench",
  "bird",
  "cat",
  "dog",
  "horse",
  "sheep",
  "cow",
  "elephant",
  "bear",
  "zebra",
  "giraffe",
  "backpack",
  "umbrella",
  "handbag",
  "tie",
  "suitcase",
  "frisbee",
  "skis",
  "snowboard",
  "sports ball",
  "kite",
  "baseball bat",
  "baseball glove",
  "skateboard",
  "surfboard",
  "tennis racket",
  "bottle",
  "wine glass",
  "cup",
  "fork",
  "knife",
  "spoon",
  "bowl",
  "banana",
  "apple",
  "sandwich",
  "orange",
  "broccoli",
  "carrot",
  "hot dog",
  "pizza",
  "donut",
  "cake",
  "chair",
  "couch",
  "potted plant",
  "bed",
  "dining table",
  "toilet",
  "tv",
  "laptop",
  "mouse",
  "remote",
  "keyboard",
  "cell phone",
  "microwave",
  "oven",
  "toaster",
  "sink",
  "refrigerator",
  "book",
  "clock",
  "vase",
  "scissors",
  "teddy bear",
  "hair drier",
  "toothbrush",
];

export const COCO_KEYPOINT_NAMES: readonly string[] = [
  "Nose",
  "Left Eye",
  "Right Eye",
  "Left Ear",
  "Right Ear",
  "Left Shoulder",
  "Right Shoulder",
  "Left Elbow",
  "Right Elbow",
  "Left Wrist",
  "Right Wrist",
  "Left Hip",
  "Right Hip",
  "Left Knee",
  "Right Knee",
  "Left Ankle",
  "Right Ankle",
];

export interface KeypointGroup {
  id: "face" | "arms" | "legs";
  label: string;
  rgb: readonly [number, number, number];
  indices: readonly number[];
}

export const COCO_KEYPOINT_GROUPS: readonly KeypointGroup[] = [
  {
    id: "face",
    label: "Face",
    rgb: [59, 130, 246],
    indices: [0, 1, 2, 3, 4],
  },
  {
    id: "arms",
    label: "Arms / Shoulders",
    rgb: [16, 185, 129],
    indices: [5, 6, 7, 8, 9, 10],
  },
  {
    id: "legs",
    label: "Legs / Hips",
    rgb: [245, 158, 11],
    indices: [11, 12, 13, 14, 15, 16],
  },
];

export const COCO_SKELETON_PAIRS: readonly (readonly [number, number])[] = [
  [15, 13],
  [13, 11],
  [16, 14],
  [14, 12],
  [11, 12],
  [5, 11],
  [6, 12],
  [5, 6],
  [5, 7],
  [6, 8],
  [7, 9],
  [8, 10],
  [1, 2],
  [0, 1],
  [0, 2],
  [1, 3],
  [2, 4],
  [3, 5],
  [4, 6],
];

export const ULTRALYTICS_PALETTE: readonly string[] = [
  "#042AFF",
  "#0BDBEB",
  "#F3F3F3",
  "#00DFB7",
  "#111F68",
  "#FF6FDD",
  "#FF444F",
  "#CCED00",
  "#00F344",
  "#BD00FF",
  "#00B4FF",
  "#DD00BA",
  "#00FFFF",
  "#26C000",
  "#01FFB3",
  "#7D24FF",
  "#7B0068",
  "#FF1B6C",
  "#FC6D2F",
  "#A2FF0B",
];

const PALETTE_RGB: readonly (readonly [number, number, number])[] =
  ULTRALYTICS_PALETTE.map((hex) => [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ]);

export function getClassRgb(
  classIndex: number
): readonly [number, number, number] {
  const n = PALETTE_RGB.length;
  const wrapped = ((Math.trunc(classIndex) % n) + n) % n;
  return PALETTE_RGB[wrapped];
}

export function getClassColor(classIndex: number, alpha = 1): string {
  const [r, g, b] = getClassRgb(classIndex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function getKeypointColor(keypointIndex: number, alpha = 1): string {
  const group =
    keypointIndex <= 4
      ? COCO_KEYPOINT_GROUPS[0]
      : keypointIndex <= 10
        ? COCO_KEYPOINT_GROUPS[1]
        : COCO_KEYPOINT_GROUPS[2];
  const [r, g, b] = group.rgb;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
