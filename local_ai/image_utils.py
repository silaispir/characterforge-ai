"""Small deterministic image helpers, independent of the inference libraries."""
from collections import deque

def remove_edge_background(image, threshold=230):
    """Remove only nearly-white pixels connected to the canvas edge.

    This is a simple white-matte cleanup, not semantic segmentation. Enclosed white
    hair/clothes are preserved; white regions touching the edge can also be removed.
    """
    out = image.convert('RGBA')
    width, height = out.size
    pixels = out.load()
    seen = bytearray(width * height)
    queue = deque()
    def enqueue(x, y):
        i = y * width + x
        if seen[i]:
            return
        seen[i] = 1
        r, g, b, a = pixels[x, y]
        if a == 0 or (min(r, g, b) >= threshold and max(r, g, b) - min(r, g, b) <= 24):
            queue.append((x, y))
    for x in range(width):
        enqueue(x, 0)
        enqueue(x, height - 1)
    for y in range(height):
        enqueue(0, y)
        enqueue(width - 1, y)
    while queue:
        x, y = queue.popleft()
        r, g, b, _ = pixels[x, y]
        pixels[x, y] = (r, g, b, 0)
        for nx, ny in ((x-1, y), (x+1, y), (x, y-1), (x, y+1)):
            if 0 <= nx < width and 0 <= ny < height:
                enqueue(nx, ny)
    return out
