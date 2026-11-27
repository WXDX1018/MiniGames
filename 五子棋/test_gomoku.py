# -*- coding: utf-8 -*-
"""gomoku.py 的离线自测：规则 / AI / 渲染，无窗口运行

    python test_gomoku.py
"""

import os
import random
import sys

os.environ.setdefault("SDL_VIDEODRIVER", "dummy")
os.environ.setdefault("SDL_AUDIODRIVER", "dummy")

import pygame  # noqa: E402

import gomoku as G  # noqa: E402

fails = 0
HERE = os.path.dirname(os.path.abspath(__file__))
SHOT_DIR = os.path.join(HERE, "screenshots")


def check(name, cond, extra=""):
    global fails
    if cond:
        print("  PASS  " + name)
    else:
        print("  FAIL  " + name + ("  " + extra if extra else ""))
        fails += 1


def board_text(b):
    sym = ".XO"
    lines = ["   " + "".join(str(i % 10) + " " for i in range(G.N))]
    for r in range(G.N):
        lines.append("%2d " % r + " ".join(sym[v] for v in b[r]))
    return "\n".join(lines)


# ---------------------------------------------------------------- 规则
print("\n[1] 五连判定")
b = G.new_board()
for c in range(3, 8):
    b[7][c] = G.BLACK
check("横向五连", G.find_win(b, 7, 5, G.BLACK) is not None)
b[7][7] = G.EMPTY
check("四连不算赢", G.find_win(b, 7, 4, G.BLACK) is None)

b2 = G.new_board()
for i in range(5):
    b2[2 + i][2 + i] = G.WHITE
check("斜向五连", len(G.find_win(b2, 4, 4, G.WHITE)) == 5)

# ---------------------------------------------------------------- AI
print("\n[2] AI 必修题")
b = G.new_board()
for c in range(3, 7):
    b[7][c] = G.WHITE          # 白四连，左端被黑堵
b[7][2] = G.BLACK
mv = G.find_best_move(b, G.WHITE, G.BLACK, "hard")
check("AI 补成五", mv and (mv["r"], mv["c"]) == (7, 7), str(mv))

b = G.new_board()
for c in range(3, 7):
    b[7][c] = G.BLACK          # 黑活四
b[3][3] = b[4][4] = G.WHITE
mv = G.find_best_move(b, G.WHITE, G.BLACK, "hard")
check("AI 堵活四", mv and mv["r"] == 7 and mv["c"] in (2, 7), str(mv))

b = G.new_board()
b[7][5] = b[7][6] = b[7][7] = G.BLACK   # 黑活三
b[4][4] = b[4][5] = G.WHITE
mv = G.find_best_move(b, G.WHITE, G.BLACK, "hard")
check("AI 封堵活三", mv and mv["r"] == 7 and mv["c"] in (4, 8), str(mv))

check("空盘落中心", G.find_best_move(G.new_board(), G.WHITE, G.BLACK, "normal")["r"] == 7)


# ---------------------------------------------------------------- 对局
def play(level, greedy_def=0.6, max_moves=225, ai_color=G.WHITE):
    """AI 对「简易贪心」对手，返回 (胜者, 手数)"""
    b = G.new_board()
    hist = []
    turn = G.BLACK
    last = None
    while len(hist) < max_moves:
        if turn == ai_color:
            mv = G.find_best_move(b, ai_color, G.BLACK if ai_color == G.WHITE else G.WHITE, level)
            r, c = mv["r"], mv["c"]
        else:
            opp = G.BLACK if turn == G.BLACK else G.WHITE
            other = G.WHITE if opp == G.BLACK else G.BLACK
            if not hist:
                r, c = 7, 7
            else:
                best, bv = None, -1
                for rr in range(G.N):
                    for cc in range(G.N):
                        if b[rr][cc] != G.EMPTY:
                            continue
                        near = any(
                            G.inside(rr + dr, cc + dc) and b[rr + dr][cc + dc] != G.EMPTY
                            for dr in range(-2, 3) for dc in range(-2, 3)
                        )
                        if not near:
                            continue
                        v = G.score_at(b, rr, cc, opp) + G.score_at(b, rr, cc, other) * greedy_def
                        v += random.random() * 30
                        if v > bv:
                            bv, best = v, (rr, cc)
                if best is None:
                    break
                r, c = best
        b[r][c] = turn
        hist.append((r, c, turn))
        if G.find_win(b, r, c, turn):
            return turn, len(hist)
        turn = G.WHITE if turn == G.BLACK else G.BLACK
    return 0, len(hist)


print("\n[3] 完整对局（AI 执白 vs 贪心对手，各 5 局）")
for level in ("easy", "normal", "hard"):
    w = d = l = 0
    moves = 0
    for _ in range(5):
        winner, n = play(level)
        moves += n
        if winner == 0:
            d += 1
        elif winner == G.WHITE:
            w += 1
        else:
            l += 1
    print("      %-6s 胜%d 负%d 和%d  平均 %d 手" % (level, w, l, d, moves // 5))

print("\n[4] 渲染（离屏跑一帧并截图）")
pygame.init()
screen = pygame.display.set_mode((G.WINDOW_W, G.WINDOW_H))
assets = G.Assets()
game = G.Game()
ui = G.UI(assets, game)

# 摆一个中局，便于检查视觉
moves = [(7, 7, 1), (8, 8, 2), (6, 8, 1), (8, 6, 2), (7, 8, 1), (9, 7, 2),
         (6, 7, 1), (5, 9, 2), (9, 9, 1), (10, 6, 2), (8, 9, 1)]
for r, c, p in moves:
    game.board[r][c] = p
    game.history.append((r, c, p))
game.current = G.BLACK
ui.hover_cell = (7, 9)

ui.draw(screen)
pygame.display.flip()
os.makedirs(SHOT_DIR, exist_ok=True)
pygame.image.save(screen, os.path.join(SHOT_DIR, "mid.png"))
check("中局渲染无异常", True)

# 胜利画面：真实五连
game.board = G.new_board()
game.history = []
five = [(7, 5, G.BLACK), (7, 6, G.BLACK), (7, 7, G.BLACK), (7, 8, G.BLACK), (7, 9, G.BLACK)]
white = [(8, 5, G.WHITE), (8, 6, G.WHITE), (9, 7, G.WHITE), (6, 7, G.WHITE), (6, 9, G.WHITE)]
seq = []
for i in range(5):
    seq.append(five[i])
    if i < len(white):
        seq.append(white[i])
for r, c, p in seq:
    game.board[r][c] = p
    game.history.append((r, c, p))
game.over = True
game.winner = G.BLACK
game.win_line = [(7, 5), (7, 6), (7, 7), (7, 8), (7, 9)]
ui.hover_cell = None
ui.draw(screen)
pygame.image.save(screen, os.path.join(SHOT_DIR, "win.png"))
check("终局渲染无异常", True)

# 空盘 + 双人模式面板
game2 = G.Game()
game2.mode = "pvp"
ui2 = G.UI(assets, game2)
ui2.draw(screen)
pygame.image.save(screen, os.path.join(SHOT_DIR, "new.png"))

print("\n[5] 点击命中与面板布局")
check("点中 (7,7)", G.cell_from_pos(*G.blend(7, 7)) == (7, 7))
check("点中 (0,0)", G.cell_from_pos(*G.blend(0, 0)) == (0, 0))
check("点中 (14,14)", G.cell_from_pos(*G.blend(14, 14)) == (14, 14))
check("棋盘外返回 None", G.cell_from_pos(5, 5) is None)
check("格线中间不误触", G.cell_from_pos(int(G.BOARD_X + G.PAD + G.CELL * 7 + G.CELL * 0.5),
                                        int(G.BOARD_Y + G.PAD + G.CELL * 7 + G.CELL * 0.5)) is None)

rects = [r for r, _ in ui.all_buttons()]
check("按钮都在面板内", all(G.PANEL_X - 1 <= r.x and r.right <= G.PANEL_X + G.PANEL_W + 1
                            for r in rects))
overlap = any(rects[i].colliderect(rects[j])
              for i in range(len(rects)) for j in range(i + 1, len(rects)))
check("按钮互不重叠", not overlap)

print("\n截图输出到 %s" % SHOT_DIR)
print("\n" + ("全部通过" if fails == 0 else "%d 项失败" % fails))
sys.exit(0 if fails == 0 else 1)
