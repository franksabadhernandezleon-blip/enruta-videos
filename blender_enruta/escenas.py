import math as m, os
import bpy as _bpy
from cine import *
from objetos import texto


def enruta_ciudad_3d(n):
    """Escena 3D ligera de ENRUTA (@enruta.cc): ciudad azul petróleo, ruta terracota, radar ámbar y card móvil."""
    ambiente(
        [(0, "08171D"), (0.55, "0F2D37"), (1, "174250")],
        niebla=0.018,
        luz_general=0.45,
        lente=35,
        brillo=0.50,
    )
    luz((-7, 12, 8), 2600, 7, "FFF1DC")
    luz((9, 6, -7), 1500, 6, "9AD7EB")
    punto((0, 2.4, 2.2), 450, "FBBF24", 0.35)

    suelo_mat = mat("08171D", 0.78, 0.15)
    bloque_mat = mat("0F2D37", 0.58, 0.25)
    losa((0, -1.6, -4), 28, 32, 0.4, suelo_mat, 0.2, 0)

    torres = [
        (-5.2, -1.0, -7.5, (2.0, 5.2, 2.0)),
        (5.4, -0.6, -8.2, (2.2, 6.0, 2.2)),
        (-6.2, -0.4, -1.8, (1.8, 4.0, 1.8)),
        (6.0, -0.8, -2.2, (1.9, 4.4, 1.9)),
        (-3.6, -1.1, -12.0, (2.4, 6.8, 2.4)),
        (3.8, -1.1, -12.5, (2.4, 6.4, 2.4)),
    ]
    for x, y, z, dim in torres:
        caja((x, y, z), dim, bloque_mat, 0.10)

    pts = [
        (-2.2, -1.32, -10.5),
        (-0.8, -1.30, -6.5),
        (0.9, -1.28, -2.5),
        (-0.2, -1.28, 1.2),
        (0.0, -1.28, 4.8),
    ]
    tubo(pts, 0.13, luminoso("E05A47", 4.2))

    beacon = bola((0.0, -0.85, 0.8), 0.24, luminoso("FBBF24", 5.5))
    anillo = toro((0.0, -1.22, 0.8), 0.72, 0.055, luminoso("FBBF24", 4.8), X90)

    hero = vacio((0.0, 0.95, 0.6))
    pega(
        [
            losa((0, 0, 0), 2.55, 4.4, 0.20, mat("08171D", 0.35, 0.45), 0.34, 0.04),
            losa((0, 0.11, 0), 2.28, 4.10, 0.05, mat("0F2D37", 0.40, 0.30), 0.24, 0.01),
            losa((0, 0.16, 1.25), 1.85, 0.62, 0.06, luminoso("E05A47", 2.2), 0.16, 0.01),
            losa((0, 0.16, -0.35), 1.85, 1.55, 0.05, mat("F4F6F5", 0.55, 0.15), 0.18, 0.01),
            texto("ENRUTA", (0, 0.21, -0.55), 0.36, mat("0F2D37", 0.5, 0.1), hero, al="CENTER"),
            texto("@enruta.cc", (0, 0.21, 0.05), 0.24, mat("E05A47", 0.45, 0.2), hero, al="CENTER"),
        ],
        hero,
    )
    hero.rotation_euler = (1.12, 0.0, 0.0)

    p = motas(120, (12, 12, 12), (0, 1.2, -2), color="FBBF24", f=0.9)
    niebla(0.0014, "174250")
    foco_en(hero, px=5)
    listo()

    tuned = {"done": False}

    def g(f):
        if not tuned["done"] and os.environ.get("BLENDER_CPU_FAST") == "1":
            tuned["done"] = True
            ee = _bpy.context.scene.eevee
            for k, v in (
                ("use_raytracing", False),
                ("taa_render_samples", 6),
                ("shadow_ray_count", 1),
                ("shadow_step_count", 3),
            ):
                try:
                    setattr(ee, k, v)
                except Exception:
                    pass
        u = f / max(1, n)
        camara((1.3 * m.sin(u * 1.4), 1.55 - 0.30 * suave(u), 11.8 - 1.5 * suave(u)), (0, 0.95, 0.2))
        hero.location = (0.0, 0.05 + 0.28 * suave(u), 0.6)
        hero.rotation_euler = (1.12 - 0.14 * m.sin(u * m.pi), -0.22 + 0.42 * suave(u), 0.04 * m.cos(u * m.pi))
        ring_p = (u * 2.2) % 1.0
        s_ring = 0.7 + 1.5 * ring_p
        anillo.scale = (s_ring, s_ring, 1.0)
        beacon.location.y = -0.85 + 0.14 * m.sin(u * 4.0 * m.pi)
        p.location.y = 1.4 * u

    return g
