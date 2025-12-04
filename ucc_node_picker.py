import cv2
import json

# ===== CONFIG =====
IMAGE_PATH = "UCC_Level04.png"             # change to your floorplan image
OUTPUT_JSON = "UCCGraph_floor4.json"
#TARGET_WIDTH = 1400

# This dict will store nodes keyed by ID (like your buildingGraph)
nodes = {}

# We need a copy of the original image to redraw markers cleanly if needed
img = None

def ask_for_metadata(x, y):
    """
    Ask user in the terminal for node metadata (id, type, floor).
    Returns (node_id, node_type, floor) or None if cancelled.
    """
    print(f"\nYou clicked at x={x}, y={y}")
    node_id = input("  Enter node ID (e.g. 135, ENTRANCE, ST2-3) or leave blank to ignore: ").strip()
    if node_id == "":
        print("  -> Skipped this point.")
        return None

    node_type = input("  Enter node type (room/stairs/door/elevator/etc.) [default=room]: ").strip()
    if node_type == "":
        node_type = "room"

    floor_str = input("  Enter floor number (e.g. 2, 3, 4) [default=2]: ").strip()
    if floor_str == "":
        floor = 2
    else:
        try:
            floor = int(floor_str)
        except ValueError:
            print("  Invalid floor, defaulting to 2.")
            floor = 2

    return node_id, node_type, floor

def mouse_callback(event, x, y, flags, param):
    global img, nodes

    if event == cv2.EVENT_LBUTTONDOWN:
        # Get metadata from user in terminal
        meta = ask_for_metadata(x, y)
        if meta is None:
            return

        node_id, node_type, floor = meta

        # Save to nodes dict
        nodes[node_id] = {
            "floor": floor,
            "x": int(x),
            "y": int(y),
            "type": node_type
            # you can later add "connections": [] here or in another script
        }

        print(f"  -> Saved node '{node_id}': {nodes[node_id]}")

        # Draw a marker and label on the image
        cv2.circle(img, (x, y), 4, (0, 0, 255), -1)
        cv2.putText(img, node_id, (x + 5, y - 5),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 0, 255), 1, cv2.LINE_AA)
        cv2.imshow("Floorplan", img)

def main():
    global img, nodes

    # Load image
    img = cv2.imread(IMAGE_PATH)
    if img is None:
        raise FileNotFoundError(f"Could not load image at: {IMAGE_PATH}")

    cv2.namedWindow("Floorplan", cv2.WINDOW_NORMAL)
    cv2.setMouseCallback("Floorplan", mouse_callback)
    cv2.namedWindow("Floorplan", cv2.WINDOW_NORMAL)
    cv2.resizeWindow("Floorplan", 1400, 900)

    print("Instructions:")
    print("  - Left-click on the image to add a node")
    print("  - Fill details in the terminal (node ID, type, floor)")
    print("  - Press 'q' in the image window to quit and save\n")

    while True:
        cv2.imshow("Floorplan", img)
        key = cv2.waitKey(1) & 0xFF

        if key == ord('q'):
            break

    cv2.destroyAllWindows()

    # Save nodes as JSON object like your buildingGraph
    with open(OUTPUT_JSON, "w") as f:
        json.dump(nodes, f, indent=2)

    print(f"\nSaved {len(nodes)} nodes to {OUTPUT_JSON}")
    print("Example JSON:")
    print(json.dumps(nodes, indent=2))

if __name__ == "__main__":
    main()


