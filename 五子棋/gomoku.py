# -*- coding: utf-8 -*-
"""
五子棋 · Gomoku（PyGame 版）

    python gomoku.py

15×15 棋盘 / 人机对战 / 三档难度 / 悔棋 / 重开 / 落子音效
"""

from __future__ import annotations

import math
import os
import random
import sys

try:
    import pygame
except ModuleNotFoundError:
    sys.stderr.write(
        "\n缺少 pygame。请用「当前这个」解释器安装：\n\n"
        "    \"%s\" -m pip install pygame\n\n"
        "（如果电脑上有多个 Python，装到别的解释器里这里是找不到的）\n"
        % sys.executable
    )
    sys.exit(1)

# ----------------------------------------------------------------------------
# 常量
# ----------------------------------------------------------------------------
N = 15
EMPTY, BLACK, WHITE = 0, 1, 2
DIRS = ((0, 1), (1, 0), (1, 1), (1, -1))
STAR_POINTS = ((3, 3), (3, 11), (11, 3), (11, 11), (7, 7))

WINDOW_W, WINDOW_H = 960, 700
BOARD_X, BOARD_Y = 36, 40
BOARD_SIZE = 620
PAD = 38
CELL = (BOARD_SIZE - PAD * 2) / (N - 1)

PANEL_X, PANEL_W = 700, 224
MODE_Y = 234
DIFF_Y = 314
ACTION_Y = 398
BTN_H = 34

C_BG_TOP = (30, 36, 48)
C_BG_BOTTOM = (11, 13, 17)
C_CARD = (26, 30, 38)
C_CARD_LINE = (38, 43, 54)
C_TEXT = (232, 234, 239)
C_MUTED = (121, 128, 143)
C_DIM = (86, 93, 107)
C_ACCENT = (233, 180, 101)
C_ACCENT_DARK = (211, 147, 63)
C_WIN = (226, 86, 86)

# 棋型评分：X=自己 O=对方或边界 .=空，按分值从高到低匹配
PATTERNS = (
    (("XXXXX",), 1000000),
    ((".XXXX.",), 200000),
    ((".XXXX", "XXXX.", "XXX.X", "X.XXX", "XX.XX"), 20000),
    ((".XXX.",), 12000),
    ((".XX.X.", ".X.XX."), 9000),
    (("XXX.", ".XXX", "XX.X", "X.XX"), 1500),
    (("..XX..",), 900),
    ((".XX.",), 500),
    ((".X.X.",), 300),
    (("XX",), 60),
    (("X",), 10),
)


# ----------------------------------------------------------------------------
# 棋规与 AI（纯函数，方便单测）
# ----------------------------------------------------------------------------
def new_board():
    return [[EMPTY] * N for _ in range(N)]


def inside(r, c):
    return 0 <= r < N and 0 <= c < N


def find_win(board, r, c, p):
    """落子后是否连成五子，返回连子坐标列表或 None"""
    for dr, dc in DIRS:
        cells = [(r, c)]
        for sign in (1, -1):
            i = 1
            while True:
                rr, cc = r + dr * i * sign, c + dc * i * sign
                if not inside(rr, cc) or board[rr][cc] != p:
                    break
                cells.append((rr, cc))
                i += 1
        if len(cells) >= 5:
            cells.sort()
            return cells
    return None


def line_str(board, r, c, dr, dc, p):
    out = []
    for i in range(-4, 5):
        if i == 0:
            out.append("X")
            continue
        rr, cc = r + dr * i, c + dc * i
        if not inside(rr, cc):
            out.append("O")
        elif board[rr][cc] == p:
            out.append("X")
        elif board[rr][cc] == EMPTY:
            out.append(".")
        else:
            out.append("O")
    return "".join(out)


def score_at(board, r, c, p):
    """假设 p 落在 (r, c) 的价值"""
    prev = board[r][c]
    board[r][c] = p
    total = 0
    big = 0
    for dr, dc in DIRS:
        s = line_str(board, r, c, dr, dc, p)
        best = 0
        for pats, val in PATTERNS:
            if any(pat in s for pat in pats):
                best = val
                break
        total += best
        if best >= 10000:
            big += 1
    board[r][c] = prev
    if big >= 2:
        total += 60000  # 双威胁
    return total


def candidates(board):
    """只考虑已有棋子周围两格内的空点"""
    has_stone = any(v for row in board for v in row)
    if not has_stone:
        return [(7, 7)]
    out = []
    for r in range(N):
        for c in range(N):
            if board[r][c] != EMPTY:
                continue
            hit = False
            for dr in range(-2, 3):
                for dc in range(-2, 3):
                    rr, cc = r + dr, c + dc
                    if inside(rr, cc) and board[rr][cc] != EMPTY:
                        hit = True
                        break
                if hit:
                    break
            if hit:
                out.append((r, c))
    return out


def find_best_move(board, ai, human, level="normal"):
    pts = candidates(board)
    if not pts:
        return None

    scored = []
    for r, c in pts:
        atk = score_at(board, r, c, ai)
        dfs = score_at(board, r, c, human)
        scored.append({"r": r, "c": c, "atk": atk, "def": dfs,
                       "val": atk * 1.28 + dfs})

    # ① 自己能成五
    wins = [s for s in scored if s["atk"] >= 1000000]
    if wins:
        return max(wins, key=lambda s: s["atk"])
    # ② 对方能成五，必须堵
    block_five = [s for s in scored if s["def"] >= 1000000]
    if block_five:
        return max(block_five, key=lambda s: s["atk"])
    # ③ 自己造活四
    open4 = [s for s in scored if s["atk"] >= 200000]
    if open4:
        return max(open4, key=lambda s: s["val"])
    # ④ 拦对方活四
    block_open4 = [s for s in scored if s["def"] >= 200000]
    if block_open4:
        return max(block_open4, key=lambda s: s["atk"])

    # ⑤ 简单：威胁会挡，但选点随意
    if level == "easy":
        if random.random() < 0.45:
            s = random.choice(scored)
            return s
        top = sorted(scored, key=lambda s: -s["val"])[:5]
        return random.choice(top)

    # ⑥ 自己造冲四（先手逼迫）
    fours = [s for s in scored if s["atk"] >= 20000]
    if fours:
        return max(fours, key=lambda s: s["val"])

    # ⑦ 估值 + 一步前瞻
    ranked = sorted(scored, key=lambda s: -s["val"])
    pool = ranked[:12] if level == "hard" else ranked[:5]

    best, best_val = None, float("-inf")
    for m in pool:
        board[m["r"]][m["c"]] = ai
        opp_best = 0
        for (qr, qc) in candidates(board):
            v = score_at(board, qr, qc, human)
            if v > opp_best:
                opp_best = v
                if opp_best >= 1000000:
                    break
        board[m["r"]][m["c"]] = EMPTY

        val = m["val"]
        if opp_best >= 1000000:
            val -= 900000
        elif opp_best >= 200000:
            val -= 120000
        elif opp_best >= 20000:
            val -= 9000
        elif opp_best >= 9000:
            val -= 2500
        val += random.random() * (30 if level == "hard" else 120)

        if val > best_val:
            best_val, best = val, m
    return best or ranked[0]


# ----------------------------------------------------------------------------
# 对局状态
# ----------------------------------------------------------------------------
class Game:
    def __init__(self):
        self.mode = "pve"      # pve | pvp
        self.level = "normal"  # easy | normal | hard
        self.human, self.ai = BLACK, WHITE
        self.reset()

    def reset(self):
        self.board = new_board()
        self.history = []          # [(r, c, p), ...]
        self.current = BLACK
        self.over = False
        self.win_line = None
        self.ai_due = None         # AI 落子的时间戳
        self.winner = 0

    # -- 落子 ----------------------------------------------------------------
    def place(self, r, c, p):
        if self.over or self.board[r][c] != EMPTY:
            return False
        self.board[r][c] = p
        self.history.append((r, c, p))

        line = find_win(self.board, r, c, p)
        if line:
            self.win_line = line
            self.winner = p
            self.over = True
            return True
        if len(self.history) >= N * N:
            self.over = True
            self.winner = 0
            return True

        self.current = WHITE if p == BLACK else BLACK
        if self.mode == "pve" and self.current == self.ai:
            self.ai_due = pygame.time.get_ticks() + 220
        return False

    def undo(self):
        if self.over:
            self.over = False
            self.win_line = None
            self.winner = 0
        self.ai_due = None
        if not self.history:
            return
        r, c, p = self.history.pop()
        self.board[r][c] = EMPTY
        # 人机模式把 AI 那手也撤掉
        if self.mode == "pve" and p == self.ai and self.history:
            r, c, p = self.history.pop()
            self.board[r][c] = EMPTY
        self.current = (WHITE if self.history[-1][2] == BLACK else BLACK) \
            if self.history else BLACK


# ----------------------------------------------------------------------------
# 绘制资源
# ----------------------------------------------------------------------------
class Assets:
    def __init__(self):
        self.font_cache = {}
        self.stone_cache = {}
        self.board_surf = self._make_board()
        self.bg_surf = self._make_bg()

    # -- 字体 ----------------------------------------------------------------
    def font(self, size, bold=False):
        key = (size, bold)
        if key not in self.font_cache:
            self.font_cache[key] = _load_font(size, bold)
        return self.font_cache[key]

    # -- 棋盘 ----------------------------------------------------------------
    @staticmethod
    def _make_board():
        s = pygame.Surface((BOARD_SIZE, BOARD_SIZE)).convert()
        top, bottom = (236, 203, 152), (203, 154, 93)
        for y in range(BOARD_SIZE):
            t = y / (BOARD_SIZE - 1)
            col = tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3))
            pygame.draw.line(s, col, (0, y), (BOARD_SIZE, y))

        grain = pygame.Surface((BOARD_SIZE, BOARD_SIZE), pygame.SRCALPHA)
        for i in range(28):
            base = (i + 0.5) * BOARD_SIZE / 28
            prev = None
            for x in range(0, BOARD_SIZE + 6, 5):
                yy = base + 6 * math.sin(x / 130.0 + i * 1.7) + 3 * math.sin(x / 39.0 + i)
                yy = max(0.0, min(BOARD_SIZE - 1.0, yy))
                if prev:
                    pygame.draw.line(grain, (104, 62, 24, 16), prev, (x, yy), 1)
                prev = (x, yy)
        s.blit(grain, (0, 0))

        # 网格
        for i in range(N):
            p = int(round(PAD + i * CELL))
            pygame.draw.line(s, (74, 46, 20), (PAD, p), (BOARD_SIZE - PAD, p), 1)
            pygame.draw.line(s, (74, 46, 20), (p, PAD), (p, BOARD_SIZE - PAD), 1)
        # 外框
        pygame.draw.rect(s, (62, 37, 14),
                         (PAD - 1, PAD - 1, BOARD_SIZE - 2 * PAD + 2,
                          BOARD_SIZE - 2 * PAD + 2), 2)
        # 星位
        for (r, c) in STAR_POINTS:
            pygame.draw.circle(s, (58, 34, 12),
                               (int(round(PAD + c * CELL)), int(round(PAD + r * CELL))), 3)
        return s

    @staticmethod
    def _make_bg():
        s = pygame.Surface((WINDOW_W, WINDOW_H)).convert()
        for y in range(WINDOW_H):
            t = y / (WINDOW_H - 1)
            col = tuple(int(C_BG_TOP[i] + (C_BG_BOTTOM[i] - C_BG_TOP[i]) * t)
                        for i in range(3))
            pygame.draw.line(s, col, (0, y), (WINDOW_W, y))
        return s

    # -- 棋子 ----------------------------------------------------------------
    def stone(self, p):
        if p in self.stone_cache:
            return self.stone_cache[p]
        radius = int(round(CELL * 0.44))
        surf = _render_stone(radius, p)
        self.stone_cache[p] = surf
        return surf


def _load_font(size, bold=False):
    """优先用系统中文黑体，避免中文变方块"""
    names = ("msyhbd.ttc", "msyh.ttc") if bold else ("msyh.ttc", "msyhl.ttc")
    root = os.path.join(os.environ.get("WINDIR", r"C:\Windows"), "Fonts")
    for name in names:
        path = os.path.join(root, name)
        if os.path.exists(path):
            try:
                return pygame.font.Font(path, size)
            except Exception:
                pass
    for name in ("simhei.ttf", "simsun.ttc", "deng.ttf"):
        path = os.path.join(root, name)
        if os.path.exists(path):
            try:
                return pygame.font.Font(path, size)
            except Exception:
                pass
    return pygame.font.SysFont("microsoftyahei,simhei,arial", size, bold=bold)


def _render_stone(radius, p):
    """4 倍超采样画球形渐变，再缩回目标尺寸"""
    ss = 4
    R = radius * ss
    size = R * 2 + 6 * ss
    surf = pygame.Surface((size, size), pygame.SRCALPHA)
    cx = cy = size // 2

    if p == BLACK:
        center, edge = (118, 122, 133), (10, 11, 15)
    else:
        center, edge = (255, 255, 255), (184, 190, 199)

    # 投影
    pygame.draw.circle(surf, (60, 36, 12, 70), (cx + ss, cy + 2 * ss), R)

    for rr in range(R, 0, -1):
        t = rr / R
        col = tuple(int(center[i] + (edge[i] - center[i]) * (t ** 0.85))
                    for i in range(3))
        ox = cx - int((1 - t) * R * 0.20)
        oy = cy - int((1 - t) * R * 0.24)
        pygame.draw.circle(surf, col, (ox, oy), rr)

    # 边缘描边
    pygame.draw.circle(surf, (0, 0, 0, 110) if p == BLACK else (150, 156, 166, 110),
                       (cx, cy), R, ss)

    # 高光
    hl = pygame.Surface((size, size), pygame.SRCALPHA)
    pygame.draw.ellipse(hl, (255, 255, 255, 70 if p == BLACK else 170),
                        (cx - R * 0.62, cy - R * 0.70, R * 0.62, R * 0.42))
    surf.blit(hl, (0, 0))

    return pygame.transform.smoothscale(surf, (size // ss, size // ss))


# ----------------------------------------------------------------------------
# 界面绘制
# ----------------------------------------------------------------------------
def blend(r, c):
    return (int(BOARD_X + PAD + c * CELL), int(BOARD_Y + PAD + r * CELL))


def rounded(surf, color, rect, radius=10, width=0):
    pygame.draw.rect(surf, color, rect, width, border_radius=radius)


class UI:
    def __init__(self, assets, game):
        self.a = assets
        self.g = game
        self.hover_cell = None
        self.hover_btn = None

    # -- 按钮几何 ------------------------------------------------------------
    @staticmethod
    def mode_rects():
        w = (PANEL_W - 8) // 2
        return [pygame.Rect(PANEL_X, MODE_Y, w, BTN_H),
                pygame.Rect(PANEL_X + w + 8, MODE_Y, w, BTN_H)]

    @staticmethod
    def diff_rects():
        w = (PANEL_W - 12) // 3
        return [pygame.Rect(PANEL_X + i * (w + 6), DIFF_Y, w, BTN_H) for i in range(3)]

    @staticmethod
    def action_rects():
        w = (PANEL_W - 8) // 2
        return [pygame.Rect(PANEL_X, ACTION_Y, w, 40),
                pygame.Rect(PANEL_X + w + 8, ACTION_Y, w, 40)]

    def all_buttons(self):
        out = []
        for i, rect in enumerate(self.mode_rects()):
            out.append((rect, ("mode", "pve" if i == 0 else "pvp")))
        for i, rect in enumerate(self.diff_rects()):
            out.append((rect, ("level", ("easy", "normal", "hard")[i])))
        for i, rect in enumerate(self.action_rects()):
            out.append((rect, ("action", "undo" if i == 0 else "restart")))
        return out

    # -- 主绘制 --------------------------------------------------------------
    def draw(self, screen):
        g = self.g
        screen.blit(self.a.bg_surf, (0, 0))

        # 棋盘
        screen.blit(self.a.board_surf, (BOARD_X, BOARD_Y))
        # 连五的线先画，压在棋子下面，只在缝隙里露出来
        if g.win_line:
            self._draw_win_line(screen)
        for r in range(N):
            for c in range(N):
                p = g.board[r][c]
                if p:
                    self._blit_stone(screen, r, c, p, 255)

        # 最后一手
        if g.history and not g.win_line:
            r, c, _ = g.history[-1]
            x, y = blend(r, c)
            pygame.draw.circle(screen, C_WIN, (x, y), max(3, int(CELL * 0.15)))

        # 悬停虚影
        if self.hover_cell and not g.over:
            r, c = self.hover_cell
            if g.board[r][c] == EMPTY:
                self._blit_stone(screen, r, c, g.current, 92)
                x, y = blend(r, c)
                ring = (36, 22, 8) if g.current == BLACK else (255, 255, 255)
                pygame.draw.circle(screen, ring, (x, y), int(CELL * 0.44), 2)

        # 连五标记
        if g.win_line:
            self._draw_win_rings(screen)

        self._draw_panel(screen)
        if g.over:
            self._draw_result(screen)

    def _blit_stone(self, screen, r, c, p, alpha):
        s = self.a.stone(p)
        x, y = blend(r, c)
        if alpha < 255:
            s = s.copy()
            s.set_alpha(alpha)
        screen.blit(s, (x - s.get_width() // 2, y - s.get_height() // 2))

    def _draw_win_line(self, screen):
        (r1, c1), (r2, c2) = self.g.win_line[0], self.g.win_line[-1]
        p1, p2 = blend(r1, c1), blend(r2, c2)
        pad = pygame.Surface((WINDOW_W, WINDOW_H), pygame.SRCALPHA)
        pygame.draw.line(pad, (226, 86, 86, 70), p1, p2, int(CELL * 0.62))
        screen.blit(pad, (0, 0))
        pygame.draw.line(screen, C_WIN, p1, p2, max(3, int(CELL * 0.20)))

    def _draw_win_rings(self, screen):
        ring = pygame.Surface((WINDOW_W, WINDOW_H), pygame.SRCALPHA)
        for (r, c) in self.g.win_line:
            pygame.draw.circle(ring, (255, 118, 108, 210), blend(r, c),
                               int(CELL * 0.47), 3)
        screen.blit(ring, (0, 0))

    # -- 侧栏 ----------------------------------------------------------------
    def _draw_panel(self, screen):
        g = self.g
        f_title = self.a.font(34, True)
        f_sub = self.a.font(11)
        f_body = self.a.font(14)
        f_small = self.a.font(11)

        screen.blit(f_title.render("五子棋", True, (244, 241, 234)), (PANEL_X, 44))
        screen.blit(f_sub.render("G O M O K U", True, C_DIM), (PANEL_X + 2, 88))

        # 状态卡
        card = pygame.Rect(PANEL_X, 122, PANEL_W, 66)
        rounded(screen, C_CARD, card, 12)
        pygame.draw.rect(screen, C_CARD_LINE, card, 1, border_radius=12)

        if g.over:
            main = "和棋" if g.winner == 0 else ("黑棋获胜" if g.winner == BLACK else "白棋获胜")
            dot_p = g.winner or g.current
            dim = False
        elif g.mode == "pve" and g.current == g.ai:
            main = "AI 思考中"
            dot_p = g.ai
            dim = True
        else:
            main = "轮到你落子" if g.mode == "pve" else (
                "黑棋落子" if g.current == BLACK else "白棋落子")
            dot_p = g.current
            dim = False

        self._dot(screen, (PANEL_X + 27, card.centery), dot_p, dim)
        screen.blit(f_body.render(main, True, C_TEXT), (PANEL_X + 48, card.y + 14))
        sub = ("共 %d 手" % len(g.history)) if g.over else ("已下 %d 手" % len(g.history))
        screen.blit(f_small.render(sub, True, C_MUTED), (PANEL_X + 48, card.y + 38))

        # 模式
        screen.blit(f_small.render("模式", True, C_DIM), (PANEL_X, MODE_Y - 22))
        labels = (("人机对战", "pve"), ("双人对战", "pvp"))
        for rect, (text, val) in zip(self.mode_rects(), labels):
            self._button(screen, rect, text, g.mode == val, ("mode", val))

        # 难度
        if g.mode == "pve":
            screen.blit(f_small.render("难度", True, C_DIM), (PANEL_X, DIFF_Y - 22))
            lv = (("简单", "easy"), ("普通", "normal"), ("困难", "hard"))
            for rect, (text, val) in zip(self.diff_rects(), lv):
                self._button(screen, rect, text, g.level == val, ("level", val))

        # 操作
        for rect, (text, act) in zip(self.action_rects(),
                                     (("悔棋", "undo"), ("重开", "restart"))):
            self._button(screen, rect, text, False, ("action", act),
                         primary=(act == "restart"), height=40)

        # 提示
        hints = ["点击交叉点落子", "R 重开    U 悔棋", "先连成五子者获胜"]
        for i, line in enumerate(hints):
            screen.blit(f_small.render(line, True, C_DIM), (PANEL_X, 480 + i * 22))

    def _button(self, screen, rect, text, active, tag, primary=False, height=None):
        hovered = self.hover_btn == tag
        if primary:
            bg = C_ACCENT if not hovered else (242, 192, 120)
            fg = (43, 29, 9)
            border = (240, 195, 131)
        elif active:
            bg = (44, 51, 63)
            fg = (240, 230, 214)
            border = (70, 79, 94)
        else:
            bg = (23, 27, 35) if not hovered else (30, 35, 44)
            fg = C_MUTED if not hovered else C_TEXT
            border = (42, 48, 60)

        r = pygame.Rect(rect.x, rect.y, rect.width, rect.height)
        rounded(screen, bg, r, 10)
        pygame.draw.rect(screen, border, r, 1, border_radius=10)
        f = self.a.font(13, primary)
        txt = f.render(text, True, fg)
        screen.blit(txt, (r.centerx - txt.get_width() // 2,
                          r.centery - txt.get_height() // 2))

    def _dot(self, screen, center, p, dim=False):
        """状态卡上的棋子指示球"""
        s = pygame.transform.smoothscale(self.a.stone(p), (26, 26))
        if dim:
            s = s.copy()
            s.set_alpha(150)
        screen.blit(s, (center[0] - 13, center[1] - 13))

    def _draw_result(self, screen):
        g = self.g
        veil = pygame.Surface((BOARD_SIZE, BOARD_SIZE), pygame.SRCALPHA)
        veil.fill((7, 9, 13, 66))
        screen.blit(veil, (BOARD_X, BOARD_Y))

        # 遮罩之上重新画一遍连线和获胜棋子，保持清晰
        if g.win_line:
            self._draw_win_line(screen)
            for (r, c) in g.win_line:
                if g.board[r][c]:
                    self._blit_stone(screen, r, c, g.board[r][c], 255)
            self._draw_win_rings(screen)

        if g.winner == 0:
            title = "和 棋"
        else:
            title = "黑棋获胜" if g.winner == BLACK else "白棋获胜"

        extra = ""
        if g.mode == "pve" and g.winner:
            extra = " · 你赢了" if g.winner == g.human else " · AI 获胜"

        cx = BOARD_X + BOARD_SIZE // 2
        card = pygame.Rect(0, 0, 322, 152)
        card.center = (cx, BOARD_Y + BOARD_SIZE - 118)

        shadow = pygame.Surface((card.width + 24, card.height + 24), pygame.SRCALPHA)
        pygame.draw.rect(shadow, (0, 0, 0, 110),
                         pygame.Rect(12, 16, card.width, card.height), border_radius=16)
        screen.blit(shadow, (card.x - 12, card.y - 4))

        rounded(screen, (20, 24, 31), card, 16)
        pygame.draw.rect(screen, (58, 65, 79), card, 1, border_radius=16)

        f1 = self.a.font(32, True)
        f2 = self.a.font(12)
        t = f1.render(title, True, (246, 240, 230))
        screen.blit(t, (cx - t.get_width() // 2, card.y + 20))

        s = f2.render("共 %d 手%s" % (len(g.history), extra), True, (155, 163, 178))
        screen.blit(s, (cx - s.get_width() // 2, card.y + 68))

        box = pygame.Rect(0, 0, 148, 38)
        box.center = (cx, card.y + 118)
        self._button(screen, box, "再来一局 (R)", False, ("action", "restart"),
                     primary=True)


# ----------------------------------------------------------------------------
# 音效（可选，失败就静音）
# ----------------------------------------------------------------------------
class Sound:
    def __init__(self):
        self.ok = False
        self.sounds = {}
        try:
            pygame.mixer.pre_init(44100, -16, 1, 256)
            pygame.mixer.init(44100, -16, 1, 256)
            self.ok = True
        except Exception:
            return
        try:
            from array import array
            for name, freq in (("place", 620.0), ("win", 880.0)):
                self.sounds[name] = pygame.mixer.Sound(
                    buffer=_beep_bytes(freq, 0.07 if name == "place" else 0.3))
        except Exception:
            self.ok = False

    def play(self, name):
        if self.ok and name in self.sounds:
            try:
                self.sounds[name].play()
            except Exception:
                pass


def _beep_bytes(freq, dur, rate=44100, vol=0.22):
    from array import array
    n = int(rate * dur)
    buf = array("h")
    for i in range(n):
        t = i / rate
        env = (1.0 - i / n) ** 2.2
        v = math.sin(2 * math.pi * freq * t * (1.0 - 0.25 * t / dur))
        buf.append(int(32767 * vol * env * v))
    return buf.tobytes()


# ----------------------------------------------------------------------------
# 主循环
# ----------------------------------------------------------------------------
def cell_from_pos(mx, my):
    x = mx - (BOARD_X + PAD)
    y = my - (BOARD_Y + PAD)
    c = round(x / CELL)
    r = round(y / CELL)
    if not inside(r, c):
        return None
    if math.hypot(x - c * CELL, y - r * CELL) > CELL * 0.62:
        return None
    return r, c


def main():
    pygame.init()
    screen = pygame.display.set_mode((WINDOW_W, WINDOW_H))
    pygame.display.set_caption("五子棋 · Gomoku")
    clock = pygame.time.Clock()

    assets = Assets()
    game = Game()
    ui = UI(assets, game)
    snd = Sound()

    last_played = 0

    def restart():
        game.reset()
        ui.hover_cell = None

    running = True
    while running:
        now = pygame.time.get_ticks()

        # AI 落子
        if (game.ai_due is not None and now >= game.ai_due and not game.over
                and game.current == game.ai):
            game.ai_due = None
            mv = find_best_move(game.board, game.ai, game.human, game.level)
            if mv:
                ended = game.place(mv["r"], mv["c"], game.ai)
                snd.play("win" if ended else "place")
                last_played = now

        for event in pygame.event.get():
            if event.type == pygame.QUIT:
                running = False

            elif event.type == pygame.KEYDOWN:
                if event.key in (pygame.K_ESCAPE, pygame.K_q):
                    running = False
                elif event.key == pygame.K_r:
                    restart()
                elif event.key in (pygame.K_u, pygame.K_z):
                    game.undo()

            elif event.type == pygame.MOUSEMOTION:
                ui.hover_cell = cell_from_pos(*event.pos)
                ui.hover_btn = None
                for rect, tag in ui.all_buttons():
                    if rect.collidepoint(event.pos):
                        ui.hover_btn = tag
                        break

            elif event.type == pygame.MOUSEBUTTONDOWN and event.button == 1:
                hit = None
                for rect, tag in ui.all_buttons():
                    if rect.collidepoint(event.pos):
                        hit = tag
                        break
                if hit:
                    kind, val = hit
                    if kind == "mode":
                        game.mode = val
                        restart()
                    elif kind == "level":
                        game.level = val
                        restart()
                    elif val == "undo":
                        game.undo()
                    else:
                        restart()
                    continue

                if game.over or game.ai_due is not None:
                    continue
                if game.mode == "pve" and game.current != game.human:
                    continue
                cell = cell_from_pos(*event.pos)
                if cell is None:
                    continue
                r, c = cell
                if game.board[r][c] != EMPTY:
                    continue
                ended = game.place(r, c, game.current)
                snd.play("win" if ended else "place")
                last_played = now
                ui.hover_cell = None

        ui.draw(screen)
        pygame.display.flip()
        clock.tick(60)

    pygame.quit()
    return 0


if __name__ == "__main__":
    sys.exit(main())
