# scripts/blender/trident_art.py
# The trident's crafted surface: the engraving, chasing and hammer work a bronzesmith
# would put on a god's weapon, written as height fields over each of its parts. Pure
# numpy, so the bake (scripts/blender/trident_detail.py) can evaluate it at every texel
# of the game mesh; nothing here moves geometry, so the silhouette is the model's own.
#
# Each part function takes points (M x 3, Blender object space: z up, the trident's
# own units) and returns (height, recess, edge):
#   height  how far the finished surface sits above (+) or below (-) the cast form, in
#           the model's units. The bake turns its slope into the normal map.
#   recess  0-1, how deep in a cut or crevice the point is: where dark verdigris and
#           grime collect (the masks texture's green).
#   edge    0-1, how exposed: crowns, ridges and lips that handling and water polish
#           bright (the masks texture's blue).
#
# The parts and their numbers mirror scripts/trident_model.py (which this file must not
# change); if that model changes, update PARTS below to match.
import numpy as np

TAU = 2.0 * np.pi

# ── The parts ────────────────────────────────────────────────────────────────────────
COLLARS = ((-6.75, 0.37, 0.085), (-6.45, 0.35, 0.06), (-2.0, 0.36, 0.08), (2.6, 0.34, 0.075), (4.25, 0.36, 0.085))
HEADS = ((0.0, 8.0, 0.0, 1.0), (-1.6, 7.6, -0.12, 0.86), (1.6, 7.6, 0.12, 0.86))
SIDE_PRONG = ((1.72, 5.7), (1.78, 6.5), (1.72, 7.15), (1.6, 7.6))


def parts():
    """Every piece build_trident() joins, with where its bounding box centre sits (x, z;
    every piece lies on y = 0), used to tell the joined mesh's pieces apart, and what
    its detail needs to know."""
    out = [dict(kind="shaft", centre=(0.0, -1.9))]
    for z, R, r in COLLARS:
        out.append(dict(kind="rope", centre=(0.0, z), c=(0.0, 0.0, z), R=R, r=r, tilt=0.0))
    out.append(dict(kind="pommel", centre=(0.0, -8.45), c=(0.0, 0.0, -8.45), r=0.44))
    out.append(dict(kind="spike", centre=(0.0, -9.15)))
    out.append(dict(kind="socket", centre=(0.0, 4.75)))
    out.append(dict(kind="rope", centre=(0.0, 5.18), c=(0.0, 0.0, 5.18), R=0.5, r=0.07, tilt=0.0))
    out.append(dict(kind="crossbar", centre=(0.0, (5.2 - 0.21 + 5.66 + 0.21) / 2)))
    for s in (-1, 1):
        out.append(dict(kind="knob", centre=(s * 1.72, 5.68), c=(s * 1.72, 0.0, 5.68), r=0.27, side=s))
    out.append(dict(kind="prong", centre=(0.0, (5.1 - 0.17 + 8.0 + 0.17) / 2), side=0, r=0.17))
    for s in (-1, 1):
        out.append(dict(kind="prong", centre=(s * 1.69, 6.65), side=s, r=0.15))
    for x, base, tilt, size in HEADS:
        out.append(dict(kind="rope", centre=(x, base), c=(x, 0.0, base), R=0.2 * size, r=0.06, tilt=tilt))
        L = 2.0 * size
        out.append(dict(kind="blade", centre=(x + np.sin(tilt) * L / 2, base + np.cos(tilt) * L / 2), origin=(x, 0.0, base), rot=tilt, L=L, hw=0.42 * size, ht=0.1 * size, r0=0.17, barb=False))
        for side in (-1, 1):
            bx = x + np.sin(tilt) * 0.14 * size + side * 0.16 * size
            bz = base + np.cos(tilt) * 0.14 * size
            rot = tilt + side * 2.2
            Lb = 0.75 * size
            out.append(dict(kind="blade", centre=(bx + np.sin(rot) * Lb / 2, bz + np.cos(rot) * Lb / 2), origin=(bx, 0.0, bz), rot=rot, L=Lb, hw=0.12 * size, ht=0.045, r0=0.07, barb=True))
    return out


# Depth of the hammer work on the knobs (1 as the web hero has it). Small polished spheres
# under a hard key light turn each blow into its own highlight; the film halves it.
KNOB_HAMMER = 1.0

# The pieces that make up the head; they get a larger share of the texture.
HEAD_KINDS = {"socket", "crossbar", "knob", "prong", "blade"}


def is_head(part):
    return part["kind"] in HEAD_KINDS or (part["kind"] == "rope" and part["c"][2] > 5.0)


# ── Shaping helpers ──────────────────────────────────────────────────────────────────


def sst(e0, e1, x):
    """smoothstep (also with e0 > e1, which runs it backwards)."""
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def cut(d, w):
    """An engraved line's section at distance d from its centre: 1 at the centre, 0 at
    half-width w. Round at the bottom and sharp at the lip, like a burin's cut."""
    k = np.clip(1.0 - d / w, 0.0, 1.0)
    return k * (2.0 - k)


def wrap(a):
    return (a + np.pi) % TAU - np.pi


def rot_y(q, ang):
    """Rotates vectors about +y (as Blender's Matrix.Rotation(ang, 4, "Y"))."""
    c, s = np.cos(ang), np.sin(ang)
    return np.stack([q[:, 0] * c + q[:, 2] * s, q[:, 1], -q[:, 0] * s + q[:, 2] * c], axis=1)


def _mix64(h):
    h = h ^ (h >> np.uint64(33))
    h = h * np.uint64(0xFF51AFD7ED558CCD)
    h = h ^ (h >> np.uint64(33))
    h = h * np.uint64(0xC4CEB9FE1A85EC53)
    return h ^ (h >> np.uint64(33))


def rand3(ix, iy, iz, seed):
    """Three repeatable random numbers in [0, 1) per integer lattice point."""
    h = (ix.astype(np.int64) * 73856093) ^ (iy.astype(np.int64) * 19349663) ^ (iz.astype(np.int64) * 83492791) ^ seed
    h = _mix64(h.astype(np.uint64))
    m = np.uint64(0xFFFFF)
    return np.stack([(h & m), ((h >> np.uint64(20)) & m), ((h >> np.uint64(40)) & m)], axis=1).astype(np.float64) / 1048576.0


def hammer(P, cell, amp, seed=7):
    """Hammer work: a field of shallow round blows (paraboloid dimples, one per Voronoi
    cell of jittered points `cell` apart), creased where two blows meet."""
    g = P / cell
    i = np.floor(g)
    f = g - i
    best = np.full(len(P), 9.0)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                r = rand3(i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz, seed)
                o = np.array([dx, dy, dz], float) + 0.15 + 0.7 * r
                np.minimum(best, ((f - o) ** 2).sum(1), out=best)
    return amp * (best - 0.25)


def _tiles(X, Y, cw, hs, R, top):
    """Overlapping circles in staggered rows: columns cw apart (X in columns), rows hs
    apart (Y in rows), odd rows shifted half a column. Where circles overlap, the one in
    the lowest row lies on top (top="low": seigaiha waves, arcs up) or the highest
    (top="high": fish scales hanging down, free edges below). Returns, per point, the
    distance to the centre of the circle it shows (metric) and how far inside the visible
    piece of it the point is (0 on every boundary)."""
    j0 = np.floor(Y)
    rows = range(-3, 4)
    win_rank = np.full(X.shape, np.inf)
    win_d = np.full(X.shape, np.inf)
    win_i = np.full(X.shape, -1)
    cand = []
    for dj in rows:
        j = j0 + dj
        off = 0.5 * np.mod(j, 2.0)
        c0 = np.round(X - off)
        for dc in (-1, 0, 1):
            cx = c0 + dc + off
            d = np.hypot((X - cx) * cw, (Y - j) * hs)
            rank = j if top == "low" else -j
            better = (d < R) & ((rank < win_rank) | ((rank == win_rank) & (d < win_d)))
            win_rank = np.where(better, rank, win_rank)
            win_d = np.where(better, d, win_d)
            win_i = np.where(better, len(cand), win_i)
            cand.append((rank, d))
    own = R - win_d
    over = np.full(X.shape, np.inf)
    for i, (rank, d) in enumerate(cand):
        # Circles that would lie on top end the piece at their rim; a neighbour in the
        # same row ends it at the line halfway between the two centres.
        np.minimum(over, np.where(rank < win_rank, d - R, np.inf), out=over)
        same = (rank == win_rank) & (win_i != i) & (d < R)
        np.minimum(over, np.where(same, (d * d - win_d * win_d) / (2.0 * cw), np.inf), out=over)
    covered = np.isfinite(win_d)
    region = np.where(covered, np.minimum(own, over), 0.0)
    return np.where(covered, win_d, R), np.maximum(region, 0.0)


def seigaiha(X, Y, cw, hs, R, rings, w):
    """Ocean waves: fans of concentric arcs. Returns the engraved-line field (0-1)."""
    dc, region = _tiles(X, Y, cw, hs, R, "low")
    lines = cut(region, w)
    for k in range(1, rings):
        lines = np.maximum(lines, cut(np.abs(dc - R * k / rings), w) * sst(0.0, w, region))
    return lines


def scales(X, Y, cw, hs, R, w):
    """Fish scales hanging toward the pommel: each stands proud at its free lower edge
    and tucks under the row above. Returns (relief 0-1, outline 0-1, rim 0-1)."""
    dc, region = _tiles(X, Y, cw, hs, R, "high")
    relief = sst(0.0, 0.45 * R, region) * (0.3 + 0.7 * np.clip(dc / R, 0.0, 1.0))
    outline = cut(region, w)
    rim = sst(0.5 * R, 0.0, R - dc) * sst(0.0, 0.5 * w, region)
    return relief, outline, rim


def rope_twist(psi, theta, R, pitch, strands=3):
    """A cable laid round a ring: `strands` strands, about `pitch` apart along it.
    Returns the strand's rounded section (0 in the lay's grooves, 1 on its crown)."""
    n = max(8, int(round(TAU * R / pitch)))
    v = ((strands * psi + n * theta) / TAU) % 1.0
    s = 2.0 * v - 1.0
    return np.sqrt(np.clip(1.0 - s * s, 0.0, 1.0))


# ── The parts' surfaces ─────────────────────────────────────────────────────────────


def _zero(P):
    z = np.zeros(len(P))
    return z, z.copy(), z.copy()


def shaft(P, part):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    rho = np.hypot(x, y)
    a = np.arctan2(y, x)
    t = (z + 1.9 + 6.3) / 12.6
    r0 = 0.31 * (1.0 - 0.14 * t)
    h, rec, edge = _zero(P)
    # The cast shaft: barely-there hammer marks, enough to break the reflections.
    h += hammer(P, 0.11, 0.0012, seed=11)
    # The flute ridges (the model's own fluting, scripts/trident_model.py) polished by
    # hands; the valleys left to the verdigris.
    phm = 8.0 * a + 1.4 * (z + 1.9)
    edge += 0.45 * sst(-0.55, -0.95, np.cos(phm))
    # The inlay channels the gold runs in: cut along the film's lines, cos(8a + 1.4z) = 1
    # (components/stage/bronze.ts draws its gold there), flat-floored with crisp walls.
    phf = 8.0 * a + 1.4 * z
    dch = np.abs(wrap(phf)) / 8.0 * rho
    floor = sst(0.021, 0.014, dch)
    clear = 1.0 - sst(0.032, 0.022, dch)  # the zone patterns stop short of the channel
    lip = sst(0.036, 0.024, dch) * (1.0 - sst(0.024, 0.018, dch))
    zh = np.zeros_like(z)  # the zone patterns' height, kept clear of the channels
    alpha = a + 1.4 * z / 8.0  # constant along a flute

    def band(z0, z1, soft=0.02):
        return sst(z0, z0 + soft, z) * sst(z1, z1 - soft, z)

    def fillets(z0, z1):
        """Two fine turned lines at each end of a zone, framing it against its collars."""
        f = np.zeros_like(z)
        for zz in (z0 + 0.035, z0 + 0.07, z1 - 0.035, z1 - 0.07):
            f = np.maximum(f, cut(np.abs(z - zz), 0.009))
        return f

    # The neck, between the pommel and the doubled collars: turned rings.
    NECK = (-8.0, -6.84)
    wn = band(*NECK)
    dz = np.abs(((z - NECK[0]) / 0.09) % 1.0 - 0.5) * 0.09
    ln = cut(dz, 0.012) * wn
    zh -= 0.0045 * ln
    rec += ln
    # The grip: a cord bound round it in ten strands, crossing the flutes' twist.
    GRIP = (-6.39, -2.08)
    wg = band(GRIP[0] + 0.1, GRIP[1] - 0.1)
    ph = TAU * z / 0.075 - 10.0 * a
    s = 2.0 * (((ph / TAU) % 1.0)) - 1.0
    cord = np.sqrt(np.clip(1.0 - s * s, 0.0, 1.0))
    zh += wg * 0.007 * (cord - 1.0)
    rec += wg * (1.0 - cord) ** 2
    edge += wg * 0.6 * cord ** 8
    fg = fillets(*GRIP) * band(*GRIP)
    zh -= 0.004 * fg
    rec += fg
    # The long middle: seigaiha, the sea's waves, one column of fans per flute.
    MID = (-1.92, 2.525)
    wm = band(MID[0] + 0.1, MID[1] - 0.1)
    sel = wm > 0
    if sel.any():
        cw = TAU * r0[sel] / 8.0
        R = cw / 2.0
        lines = seigaiha(alpha[sel] / TAU * 8.0 + 0.5, z[sel] / (R / 2.0), cw, R / 2.0, R, 2, 0.012)
        zh[sel] -= 0.005 * lines * wm[sel]
        rec[sel] += lines * wm[sel]
    fm = fillets(*MID) * band(*MID)
    zh -= 0.004 * fm
    rec += fm
    # Below the head: scales, which carry on up the prongs.
    UP = (2.675, 4.165)
    wu = band(UP[0] + 0.1, UP[1] - 0.06)
    sel = wu > 0
    if sel.any():
        cw = TAU * r0[sel] / 16.0
        R = 0.6 * cw
        relief, outline, rim = scales(alpha[sel] / TAU * 16.0, z[sel] / (0.5 * cw), cw, 0.5 * cw, R, 0.009)
        zh[sel] += wu[sel] * (0.006 * (relief - 1.0) - 0.003 * outline)
        rec[sel] += wu[sel] * (outline + 0.15 * (1.0 - relief))
        edge[sel] += wu[sel] * 0.7 * rim
    fu = fillets(*UP) * band(*UP)
    zh -= 0.004 * fu
    rec += fu
    h += zh * clear - 0.010 * floor
    rec = rec * clear + floor
    edge = edge * (1.0 - floor) + lip
    return h, rec, edge


def rope(P, part):
    """The collars and rings: twisted cable, three strands."""
    c = np.asarray(part["c"])
    q = rot_y(P - c, -part["tilt"])
    R, r = part["R"], part["r"]
    rho = np.hypot(q[:, 0], q[:, 1])
    theta = np.arctan2(q[:, 1], q[:, 0])
    psi = np.arctan2(q[:, 2], rho - R)
    pitch = 0.1 if r > 0.065 else 0.085
    crown = rope_twist(psi, theta, R + r, pitch)
    depth = 0.11 * r
    h = depth * (crown - 1.0)
    # The strands' fibres, laid the other way round.
    n = max(8, int(round(TAU * (R + r) / pitch)))
    h += 0.0009 * np.cos(3 * n * theta - 11 * psi) * crown
    return h, (1.0 - crown) ** 2, crown ** 6


def pommel(P, part):
    """Gadrooned below, a string of pearls round the equator, hammered above."""
    c = np.asarray(part["c"])
    q = P - c
    d = np.linalg.norm(q, axis=1)
    lat = np.arcsin(np.clip(q[:, 2] / d, -1.0, 1.0))
    lon = np.arctan2(q[:, 1], q[:, 0])
    r = part["r"]
    h, rec, edge = _zero(P)
    # Gadroons: sixteen lobes running down to the spike.
    wl = sst(-0.24, -0.34, lat) * sst(-1.2, -1.02, lat)
    s = 2.0 * ((lon * 16.0 / TAU) % 1.0) - 1.0
    lobe = np.sqrt(np.clip(1.0 - s * s, 0.0, 1.0))
    h += wl * 0.014 * (lobe - 1.0)
    rec += wl * (1.0 - lobe) ** 2
    edge += wl * 0.6 * lobe ** 6
    # Pearls on the equator, between two fillets.
    LAT0 = -0.13
    npearl = 30
    dlon = np.abs(wrap(lon * npearl)) / npearl * r * np.cos(lat)
    dp = np.hypot(dlon, (lat - LAT0) * r)
    pr = 0.041
    pearl = np.sqrt(np.clip(1.0 - (dp / pr) ** 2, 0.0, 1.0))
    wp = sst(LAT0 - 0.2, LAT0 - 0.14, lat) * sst(LAT0 + 0.2, LAT0 + 0.14, lat)
    h += wp * 0.012 * (pearl - 1.0)
    rec += wp * (1.0 - pearl) ** 3
    edge += wp * 0.8 * pearl ** 4
    for la in (LAT0 - 0.115, LAT0 + 0.115):
        f = cut(np.abs(lat - la) * r, 0.008)
        h -= 0.004 * f
        rec += f
    # Above, plain metal under the hammer.
    h += sst(LAT0 + 0.14, LAT0 + 0.22, lat) * hammer(P, 0.075, 0.0022, seed=5)
    return h, rec, edge


def spike(P, part):
    """The pommel's point: spiral grooves, like a turned shell."""
    a = np.arctan2(P[:, 1], P[:, 0])
    v = ((5.0 * a + TAU * P[:, 2] / 0.2) / TAU) % 1.0
    ln = cut(np.abs(v - 0.5) * 0.11, 0.012)
    return -0.005 * ln, ln, np.zeros(len(P))


def socket(P, part):
    """The flared socket: lotus petals rising to the head, a second row between."""
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    th = np.arctan2(y, x)
    t = (z - 4.325) / 0.85
    rr = 0.3 + 0.2 * np.clip(t, 0.0, 1.0)
    h, rec, edge = _zero(P)
    n = 10
    arc = np.pi / n * rr  # metric half-width of one petal's slot

    def petal(q, tip):
        W = np.sin(np.pi * (0.25 + 0.75 * np.clip(t / tip, 0.0, 1.0)))
        W = np.where(t < tip, W, 0.0) * 0.94
        return (W - np.abs(q)) * arc  # > 0 inside, metric distance to its outline

    q1 = wrap(n * th) / np.pi
    q2 = wrap(n * th + np.pi) / np.pi
    d1 = petal(q1, 0.86)
    d2raw = petal(q2, 0.6)
    front = d1 > 0
    d2 = np.where(front, -1.0, d2raw)  # the back row only shows between the front petals
    inside = np.maximum(d1, d2)
    raised = sst(0.0, 0.05, inside)
    h += 0.006 * (raised - 1.0)
    dout = np.where(front, d1, np.minimum(-d1, np.abs(d2raw)))
    outline = cut(dout, 0.009) * sst(-0.05, 0.02, t)
    rib = cut(np.abs(q1) * arc, 0.006) * front * sst(0.75, 0.55, t) * sst(0.05, 0.12, t)
    h -= 0.004 * outline + 0.003 * rib
    rec += outline + rib + 0.5 * (1.0 - raised)
    edge += 0.5 * sst(0.01, 0.04, inside) * (1.0 - rib)
    h += hammer(P, 0.07, 0.0012, seed=3)
    return h, rec, edge


# The meander on the crossbar's faces: a Greek key, 4 units long and 3 tall per repeat,
# drawn as axis-aligned strokes (x0, y0, x1, y1).
KEY = ((1, 0, 4, 0), (0, 0, 0, 3), (0, 3, 3, 3), (3, 3, 3, 1), (3, 1, 1, 1), (1, 1, 1, 0))


def _key_dist(u, w):
    d = np.full(u.shape, np.inf)
    for shift in (-4.0, 0.0, 4.0):
        for x0, y0, x1, y1 in KEY:
            cx, cy = (x0 + x1) / 2 + shift, (y0 + y1) / 2
            hx, hy = abs(x1 - x0) / 2, abs(y1 - y0) / 2
            dx = np.maximum(np.abs(u - cx) - hx, 0.0)
            dy = np.maximum(np.abs(w - cy) - hy, 0.0)
            np.minimum(d, np.hypot(dx, dy), out=d)
    return d


def crossbar(P, part):
    """The crossbar: a meander band on its front and back, hammered above and below."""
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    k = 2.0 * 0.46 / 1.7 ** 2  # zc'' of the bar's parabola z = 5.2 + 0.46 (x / 1.7)^2
    x0 = x.copy()
    for _ in range(3):  # the nearest point on the bar's axis (Newton)
        zc = 5.2 + 0.5 * k * x0 * x0
        sl = k * x0
        f = (x - x0) + (z - zc) * sl
        fp = -1.0 - sl * sl + (z - zc) * k
        x0 = x0 - f / fp
    zc = 5.2 + 0.5 * k * x0 * x0
    sl = k * x0
    nrm = np.sqrt(1.0 + sl * sl)
    up = (-(x - x0) * sl + (z - zc)) / nrm  # offset along the bar's upward normal
    psi = np.arctan2(y, up)  # 0 on top, +-pi/2 on the faces
    s = (x0 * np.sqrt(1.0 + (k * x0) ** 2) + np.arcsinh(k * x0) / k) / 2.0  # arc length
    r = 0.21
    wv = (np.abs(psi) - np.pi / 2) * r  # metric offset from the face's centre line
    g = 0.062
    h, rec, edge = _zero(P)
    END = 1.42  # |x| where the frieze stops, short of the knobs (they swallow the bar ~1.55)
    inband = (np.abs(wv) < 2.5 * g + 0.02) & (np.abs(x0) < END + 0.02)
    u = np.mod(s * np.sign(psi) / g, 4.0)
    wk = wv / g + 1.5
    dk = np.where(np.abs(x0) < END - 0.03, _key_dist(u, wk) * g, np.inf)
    dk = np.minimum(dk, np.abs(np.abs(wv) - 2.5 * g))  # the band's borders
    dk = np.minimum(dk, np.where(np.abs(wv) < 2.5 * g, np.abs(np.abs(x0) - END), np.inf))
    ln = cut(dk, 0.0115) * inband
    h -= 0.005 * ln
    rec += ln
    edge += 0.35 * sst(0.026, 0.012, dk) * (1.0 - sst(0.012, 0.006, dk)) * inband
    # The bar's crest, polished.
    edge += 0.5 * sst(0.5, 0.15, np.abs(psi))
    off = np.maximum(sst(2.5 * g + 0.01, 2.5 * g + 0.04, np.abs(wv)), sst(END + 0.01, END + 0.04, np.abs(x0)))
    h += off * hammer(P, 0.08, 0.002, seed=9)
    return h, rec, edge


def knob(P, part):
    """The crossbar's ends: a spiral volute on each face, like a shell's, mirrored left to
    right; hammered round the sides."""
    c = np.asarray(part["c"])
    r = part["r"]
    q = P - c
    n = q / np.linalg.norm(q, axis=1)[:, None]
    face = np.where(n[:, 1] >= 0, 1.0, -1.0)
    gam = np.arccos(np.clip(np.abs(n[:, 1]), 0.0, 1.0))
    rs = gam * r  # distance from the face's pole over the sphere
    beta = np.arctan2(n[:, 2], n[:, 0] * part["side"] * face)
    pitch = 0.068
    b = pitch / TAU
    darm = np.abs(wrap(rs / b - beta)) * b
    disc = sst(0.25, 0.23, rs) * sst(0.01, 0.025, rs)
    ln = cut(darm, 0.0115) * disc
    ring = cut(np.abs(rs - 0.268), 0.01)
    h = -0.0055 * ln - 0.004 * ring
    # The spiral's band between the cuts stands a little proud, domed.
    h += 0.002 * np.cos(np.pi * darm / (pitch / 2)) * disc
    h += sst(0.27, 0.3, rs) * hammer(P, 0.07, 0.0018 * KNOB_HAMMER, seed=13)
    rec = ln + ring
    edge = 0.5 * sst(0.02, 0.0, np.abs(darm - pitch / 2)) * disc
    return h, rec, edge


def prong(P, part):
    """The prongs' shafts: fish scales, carrying on from below the head."""
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    side = part["side"]
    if side == 0:
        xc = np.zeros_like(z)
    else:
        zz = [p[1] for p in SIDE_PRONG]
        xx = [p[0] for p in SIDE_PRONG]
        xc = side * np.interp(z, zz, xx)
    a = np.arctan2(y, (x - xc) * (side if side else 1.0))
    ncol = 10 if side == 0 else 9
    cw = TAU * part["r"] / ncol
    R = 0.6 * cw
    relief, outline, rim = scales(a / TAU * ncol, z / (0.5 * cw), cw, 0.5 * cw, R, 0.0085)
    h = 0.0055 * (relief - 1.0) - 0.003 * outline
    return h, outline + 0.15 * (1.0 - relief), 0.7 * rim


def blade(P, part):
    """The spearheads and barbs: honed cutting edges with a narrow secondary bevel, a
    sharpened midrib, an inlaid line following each edge, rings where the blade leaves
    its socket, and the faces left with the smith's hammer."""
    o = np.asarray(part["origin"])
    q = rot_y(P - o, -part["rot"])
    x, y, z = q[:, 0], q[:, 1], q[:, 2]
    L, hw, r0 = part["L"], part["hw"], part["r0"]
    barb = part["barb"]
    t = np.clip(z / L, 0.0, 1.0)
    s = np.minimum(1.0, t / 0.22)
    s = s * s * (3.0 - 2.0 * s)
    leaf = np.sin(np.pi * t ** 0.62)
    w = np.maximum(r0 * (1.0 - s) + hw * leaf * s, 1e-3)
    ax = np.abs(x)
    de = np.clip(w - ax, 0.0, None)  # distance in from the cutting edge
    opened = sst(0.2, 0.32, t) * sst(0.995, 0.95, t)
    h, rec, edge = _zero(P)
    # The honed edge: a narrow, steeper facet that catches a bright line.
    bev = 0.016 if barb else 0.028
    h -= 0.5 * np.maximum(bev - de, 0.0) * opened
    # The midrib, sharpened into a crisp ridge.
    mr = 0.02 if barb else 0.034
    h -= 0.3 * np.minimum(ax, mr) * opened
    # A line inlaid along each edge, converging to the point.
    inset = 0.036 if barb else 0.072
    lw = 0.01 if barb else 0.0135
    reach = sst(0.28, 0.38, t) * sst(0.9, 0.8, t) * (de < 0.5 * w)
    ln = cut(np.abs(de - inset), lw) * reach
    h -= 0.0045 * ln
    rec += ln
    if not barb:
        # Fullers: a shallow rounded groove down each face, between the rib and the line.
        fw = 0.032
        fu = cut(np.abs(ax - 0.42 * w), fw) * sst(0.32, 0.42, t) * sst(0.8, 0.7, t) * (w > 0.12)
        h -= 0.006 * fu * fu
        rec += 0.5 * fu
        # Rings where the blade grows out of its socket, and a chevron above them.
        for tz in (0.05, 0.085):
            f = cut(np.abs(z - tz * L), 0.009) * sst(0.2, 0.15, t)
            h -= 0.004 * f
            rec += f
        zc = 0.25 * L + 0.55 * ax
        f = cut(np.abs(z - zc), 0.009) * sst(0.14, 0.2, t) * sst(0.42, 0.36, t) * (de > 0.03)
        h -= 0.004 * f
        rec += f
    h += hammer(P, 0.05 if barb else 0.065, 0.0016 if barb else 0.0024, seed=17) * sst(0.15, 0.3, t)
    edge += np.maximum(sst(bev + 0.006, 0.0, de), sst(mr + 0.004, 0.0, ax)) * opened
    return h, rec, edge


KINDS = {"shaft": shaft, "rope": rope, "pommel": pommel, "spike": spike, "socket": socket, "crossbar": crossbar, "knob": knob, "prong": prong, "blade": blade}


# ── Unwrapping ───────────────────────────────────────────────────────────────────────
# Each piece is unwrapped along its own form, the way a modeller lays out a turned or
# cast part: one rectangle (or an exactly unrolled cone) per piece, in model units so
# every piece gets the same texel density. chart() returns the piece's periodic angles
# (the bake keeps each face on one side of their seam) and a function that turns the
# fixed angles and the points into UVs. The seams fall where they are least seen: inside
# a gold channel on the shaft, on the hidden inner side of the rings, under the bar.


def _cone(apex_z, sin_half):
    def fn(A, P):
        s = np.sqrt((P[:, 2] - apex_z) ** 2 + P[:, 0] ** 2 + P[:, 1] ** 2)
        phi = A[:, 0] * sin_half
        return np.stack([s * np.cos(phi), s * np.sin(phi)], axis=1)

    return fn


def chart(part, P):
    k = part["kind"]
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    if k == "shaft":
        al = wrap(np.arctan2(y, x) + 1.4 * z / 8.0)  # along the twist; the seam, +-pi, is a channel's line
        return al[:, None], lambda A, P: np.stack([A[:, 0] * 0.29, P[:, 2]], axis=1)
    if k == "rope":
        c = np.asarray(part["c"])
        q = rot_y(P - c, -part["tilt"])
        R, r = part["R"], part["r"]
        th = np.arctan2(q[:, 1], q[:, 0])
        psi = np.arctan2(q[:, 2], np.hypot(q[:, 0], q[:, 1]) - R)
        return np.stack([th, psi], axis=1), lambda A, P: np.stack([A[:, 0] * (R + 0.7 * r), A[:, 1] * r], axis=1)
    if k in ("pommel", "knob"):
        c = np.asarray(part["c"])
        r = part["r"]

        def fn(A, P):
            q = P - c
            lat = np.arcsin(np.clip(q[:, 2] / np.linalg.norm(q, axis=1), -1.0, 1.0))
            return np.stack([A[:, 0] * r, lat * r], axis=1)

        # The seam faces the crossbar on both knobs (where the bar swallows it).
        return np.arctan2(y - c[1], (x - c[0]) * (part.get("side", 1) or 1))[:, None], fn
    if k == "prong":
        side = part["side"]
        xc = np.zeros_like(z) if side == 0 else side * np.interp(z, [p[1] for p in SIDE_PRONG], [p[0] for p in SIDE_PRONG])
        a = np.arctan2(y, (x - xc) * (side if side else 1.0))
        r = part["r"]
        return a[:, None], lambda A, P: np.stack([A[:, 0] * r, P[:, 2]], axis=1)
    if k == "crossbar":
        kk = 2.0 * 0.46 / 1.7 ** 2
        x0 = x.copy()
        for _ in range(3):
            zc = 5.2 + 0.5 * kk * x0 * x0
            sl = kk * x0
            x0 = x0 - ((x - x0) + (z - zc) * sl) / (-1.0 - sl * sl + (z - zc) * kk)
        zc = 5.2 + 0.5 * kk * x0 * x0
        sl = kk * x0
        up = (-(x - x0) * sl + (z - zc)) / np.sqrt(1.0 + sl * sl)
        psi = np.arctan2(y, up)  # 0 on top, +-pi (the seam) underneath
        s = (x0 * np.sqrt(1.0 + (kk * x0) ** 2) + np.arcsinh(kk * x0) / kk) / 2.0
        return psi[:, None], lambda A, P: np.stack([s, A[:, 0] * 0.21], axis=1)
    if k == "socket":
        # r 0.3 at z 4.325 to 0.5 at 5.175: apex at z 3.05, half-angle sin 0.2 / 0.8732.
        return np.arctan2(y, x)[:, None], _cone(4.325 - 0.3 * 0.85 / 0.2, 0.2 / np.hypot(0.85, 0.2))
    if k == "spike":
        # r 0.34 at z -8.75 to a point at -9.55.
        return np.arctan2(y, x)[:, None], _cone(-9.55, 0.34 / np.hypot(0.8, 0.34))
    return None, None


def surface(part, P):
    return KINDS[part["kind"]](P, part)


def perturb(part, P, N, eps):
    """The detailed normal: the cast surface's normal N tipped by the height field's slope
    (central differences over the tangent plane, eps apart), with the masks."""
    h, rec, edge = surface(part, P)
    ref = np.where(np.abs(N[:, 2:3]) < 0.9, np.array([[0.0, 0.0, 1.0]]), np.array([[1.0, 0.0, 0.0]]))
    t1 = np.cross(N, ref)
    t1 /= np.linalg.norm(t1, axis=1)[:, None]
    t2 = np.cross(N, t1)
    g = np.zeros_like(N)
    for tv in (t1, t2):
        hp = surface(part, P + eps * tv)[0]
        hm = surface(part, P - eps * tv)[0]
        g += ((hp - hm) / (2.0 * eps))[:, None] * tv
    # A hand-cut surface never turns a fold; keep the slopes believable.
    gl = np.linalg.norm(g, axis=1)
    g *= (np.minimum(gl, 2.5) / np.maximum(gl, 1e-9))[:, None]
    n = N - g
    n /= np.linalg.norm(n, axis=1)[:, None]
    return n, h, np.clip(rec, 0.0, 1.0), np.clip(edge, 0.0, 1.0)
