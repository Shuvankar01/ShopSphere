"""Generate genuine, self-contained SVG illustrations for local product images.

This replaces the unsafe historical ``fix_images.py`` behaviour of copying
``placeholder.svg`` into ``.jpg``/``.png`` files. This script:

* only ever writes files whose extension is ``.svg``;
* validates each document with ``xml.etree.ElementTree`` before writing;
* never copies placeholder content into raster extensions.

Usage (from ``backend/``)::

    python scripts/generate_product_svgs.py
    python scripts/generate_product_svgs.py --check

``--check`` reports missing/invalid assets without writing anything.
"""

from __future__ import annotations

import argparse
from pathlib import Path
import sys
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[2]
IMAGES_DIR = ROOT / "frontend" / "public" / "images" / "products"

# Soft background palettes (start, end) used behind the product glyph.
BACKGROUNDS = [
    ("#ecfeff", "#cffafe"),
    ("#eff6ff", "#dbeafe"),
    ("#f5f3ff", "#ede9fe"),
    ("#fff1f2", "#ffe4e6"),
    ("#fffbeb", "#fef3c7"),
    ("#f0fdf4", "#dcfce7"),
    ("#f0f9ff", "#e0f2fe"),
    ("#eef2ff", "#e0e7ff"),
    ("#f8fafc", "#e2e8f0"),
    ("#fdf2f8", "#fce7f3"),
]

# Product colour triples: primary, secondary, accent.
PALETTES = [
    ("#0f766e", "#115e59", "#f59e0b"),
    ("#1d4ed8", "#1e3a8a", "#38bdf8"),
    ("#7c3aed", "#4c1d95", "#f472b6"),
    ("#be123c", "#881337", "#fbbf24"),
    ("#b45309", "#78350f", "#fde68a"),
    ("#15803d", "#14532d", "#a3e635"),
    ("#0369a1", "#075985", "#f97316"),
    ("#4338ca", "#312e81", "#facc15"),
    ("#0f172a", "#334155", "#22d3ee"),
    ("#9f1239", "#4c0519", "#fb7185"),
]

# (relative path without extension, display title, glyph kind, palette index,
#  detail callout, variants)
PRODUCTS = [
    # Electronics
    ("electronics/smartphone-novax", "Nova X Smartphone", "smartphone", 7, "6.5\" AMOLED display", ("base", "alt", "detail")),
    ("electronics/earbuds-soundwave", "SoundWave Earbuds", "earbuds", 8, "Wireless charging case", ("base", "alt", "detail")),
    ("electronics/smartwatch-pulse", "Pulse Smartwatch", "smartwatch", 1, "Health tracking display", ("base", "alt", "detail")),
    ("electronics/adapter-multiport", "USB-C Multiport Adapter", "adapter", 6, "USB, HDMI and USB-C ports", ("base", "alt", "detail")),
    # Computers
    ("computers/laptop-probook14", "ProBook 14 Laptop", "laptop", 8, "14\" full-HD display", ("base", "alt", "detail")),
    ("computers/monitor-viewmax27", "ViewMax 27 Monitor", "monitor", 1, "27\" IPS panel", ("base", "alt", "detail")),
    ("computers/ssd-swiftdrive1tb", "SwiftDrive 1TB SSD", "ssd", 0, "NVMe PCIe interface", ("base", "alt", "detail")),
    ("computers/router-meshax3000", "MeshRouter AX3000", "router", 6, "Four high-gain antennas", ("base", "alt", "detail")),
    ("computers/keyboard-ergomech", "ErgoKeyboard Mechanical", "keyboard", 9, "Tactile mechanical switches", ("base", "alt", "detail")),
    ("computers/mouse-precision", "PrecisionMouse Wireless", "mouse", 3, "Ergonomic scroll wheel", ("base", "alt", "detail")),
    # Fashion
    ("fashion/tee-classiccotton", "Classic Cotton Tee", "tshirt", 2, "Soft 100% cotton fabric", ("base", "alt", "detail")),
    ("fashion/shirt-oxford", "Oxford Button Shirt", "shirt", 1, "Button-down collar", ("base", "alt", "detail")),
    ("fashion/jeans-slimfit", "Slim Fit Jeans", "jeans", 0, "Stretch denim comfort", ("base", "alt", "detail")),
    ("fashion/hoodie-pullover", "Pullover Hoodie", "hoodie", 4, "Brushed fleece lining", ("base", "alt", "detail")),
    ("fashion/polo-everyday", "Everyday Polo", "polo", 5, "Breathable pique cotton", ("base", "alt", "detail")),
    ("fashion/blouse-flowy", "Flowy Blouse", "blouse", 9, "Lightweight viscose blend", ("base", "alt", "detail")),
    # Footwear
    ("footwear/sneakers-urban", "Urban Sneakers", "sneaker", 3, "Cushioned rubber sole", ("base", "alt", "detail")),
    ("footwear/running-rush", "Rush Running Shoes", "running-shoe", 6, "Responsive foam cushioning", ("base", "alt", "detail")),
    ("footwear/casual-wayfarer", "Wayfarer Casual Shoes", "casual-shoe", 4, "Everyday canvas upper", ("base", "alt", "detail")),
    ("footwear/sandals-breeze", "Breeze Sandals", "sandals", 5, "Adjustable comfort straps", ("base", "alt", "detail")),
    # Home
    ("home/blender-quickblend", "QuickBlend Mixer", "blender", 6, "600W blending base", ("base", "alt", "detail")),
    ("home/cookware-chefpan", "ChefPan 3-Piece Set", "pan", 3, "Non-stick cooking surface", ("base", "alt", "detail")),
    ("home/storage-stackbox", "StackBox Storage Set", "storage", 0, "Airtight stackable lids", ("base", "alt", "detail")),
    ("home/diffuser-aroma", "Aroma Diffuser", "diffuser", 2, "Quiet ultrasonic mist", ("base", "alt", "detail")),
    # Beauty
    ("beauty/serum-hydraglow", "HydraGlow Serum", "serum", 9, "30ml hydrating dropper", ("base", "alt", "detail")),
    ("beauty/shampoo-silkshine", "SilkShine Shampoo", "shampoo", 1, "400ml gentle formula", ("base", "alt", "detail")),
    ("beauty/bodywash-cleanfresh", "CleanFresh Body Wash", "bodywash", 5, "500ml refreshing wash", ("base", "alt", "detail")),
    # Books
    ("books/book-pythonessentials", "Python Essentials", "book-code", 6, "420 pages, beginner level", ("base", "alt", "detail")),
    ("books/book-webtech", "Web Tech Fundamentals", "book-web", 1, "Modern web concepts", ("base", "alt", "detail")),
    ("books/book-coastaltales", "Coastal Tales", "book-wave", 7, "Short stories by the sea", ("base", "alt", "detail")),
    ("books/book-studysmarter", "Study Smarter", "book-bulb", 4, "Practical learning habits", ("base", "alt", "detail")),
    # Sports
    ("sports/dumbbells-adjustable", "Adjustable Dumbbells", "dumbbell", 8, "5-25kg weight range", ("base", "alt", "detail")),
    ("sports/yogamat-pro", "Yoga Mat Pro", "yoga-mat", 2, "6mm non-slip cushion", ("base", "alt", "detail")),
    ("sports/backpack-trail30l", "Trail Backpack 30L", "backpack", 5, "Ripstop outdoor shell", ("base", "alt", "detail")),
    ("sports/cricketbat-light", "Cricket Bat Light", "cricket-bat", 4, "Balanced willow blade", ("base", "alt", "detail")),
    ("sports/football-match", "Match Football", "football", 9, "Durable match-ready grip", ("base", "alt", "detail")),
    # Grocery
    ("grocery/coffeecoldbrew", "Cold Brew Coffee", "coffee", 4, "Smooth 1L cold brew", ("base", "alt", "detail")),
    ("grocery/snackmix-crunch", "Crunch Mix Snacks", "snack-bag", 7, "Crunchy savoury mix", ("base", "alt", "detail")),
    ("grocery/rice-basmati5kg", "Basmati Rice 5kg", "rice-sack", 5, "Aromatic long grain", ("base", "alt", "detail")),
    # Bags & accessories
    ("accessories/backpack-urban", "Urban Backpack", "backpack", 7, "Padded laptop sleeve", ("base", "alt", "detail")),
    ("accessories/wallet-slim", "Slim Wallet", "wallet", 4, "Six card slots", ("base", "alt", "detail")),
    ("accessories/sunglasses-aviator", "Aviator Sunglasses", "sunglasses", 8, "UV400 metal frame", ("base", "alt", "detail")),
    ("accessories/organizer-tech", "Tech Organizer", "organizer", 0, "Elastic cable loops", ("base", "alt", "detail")),
    # Legacy starter products (previously used placeholder.svg)
    ("electronics/smartphone-x", "Smartphone X", "smartphone", 3, "Advanced daily performance", ("base",)),
    ("fashion/cotton-tshirt", "Cotton T-Shirt", "tshirt", 5, "Everyday cotton comfort", ("base",)),
]


def _glyph(kind: str, p: str, s: str, a: str) -> str:
    """Return product-specific SVG markup centred around (0, 0)."""
    common = f'stroke="{s}" stroke-width="6" stroke-linejoin="round"'
    if kind == "backpack":
        return f"""
<ellipse cx="0" cy="178" rx="135" ry="22" fill="{s}" opacity=".18"/>
<path d="M-112 -92 Q-138 8 -112 148 Q-102 178 -64 178 H64 Q102 178 112 148 Q138 8 112 -92 Q74 -152 0 -152 Q-74 -152 -112 -92Z" fill="{p}" {common}/>
<path d="M-66 -118 Q0 -176 66 -118" fill="none" stroke="{s}" stroke-width="18" stroke-linecap="round"/>
<path d="M-132 -38 Q-172 22 -142 98" fill="none" stroke="{s}" stroke-width="20" stroke-linecap="round" opacity=".55"/>
<path d="M132 -38 Q172 22 142 98" fill="none" stroke="{s}" stroke-width="20" stroke-linecap="round" opacity=".55"/>
<rect x="-76" y="18" width="152" height="98" rx="26" fill="{s}" opacity=".82"/>
<path d="M0 18 V116" stroke="{a}" stroke-width="8" stroke-linecap="round"/>
<circle cx="0" cy="70" r="9" fill="{a}"/>
<path d="M-92 -20 H-44 M44 -20 H92" stroke="{a}" stroke-width="7" stroke-linecap="round" opacity=".8"/>
"""
    if kind == "wallet":
        return f"""
<ellipse cx="0" cy="150" rx="160" ry="20" fill="{s}" opacity=".18"/>
<rect x="-166" y="-112" width="332" height="216" rx="32" fill="{p}" {common}/>
<path d="M-166 -58 H96 Q166 -58 166 10 V104" fill="{s}" opacity=".42"/>
<rect x="-142" y="-84" width="196" height="124" rx="18" fill="#fff" opacity=".18"/>
<rect x="-120" y="-56" width="142" height="31" rx="10" fill="{a}" transform="rotate(-7 -49 -40)"/>
<rect x="-116" y="-14" width="142" height="31" rx="10" fill="#fff" opacity=".78" transform="rotate(-7 -45 2)"/>
<rect x="-112" y="28" width="142" height="31" rx="10" fill="{s}" opacity=".7" transform="rotate(-7 -41 44)"/>
<circle cx="112" cy="62" r="18" fill="{a}"/>
<path d="M100 62 H124 M112 50 V74" stroke="{s}" stroke-width="5" stroke-linecap="round"/>
<path d="M-140 104 H-30" stroke="{a}" stroke-width="5" stroke-dasharray="9 9" opacity=".8"/>
"""
    if kind == "sunglasses":
        return f"""
<ellipse cx="0" cy="150" rx="190" ry="20" fill="{s}" opacity=".16"/>
<path d="M-198 -46 Q-112 -82 -22 -28" fill="none" stroke="{s}" stroke-width="18" stroke-linecap="round"/>
<path d="M198 -46 Q112 -82 22 -28" fill="none" stroke="{s}" stroke-width="18" stroke-linecap="round"/>
<path d="M-176 -24 Q-174 96 -78 104 Q16 112 18 -16 Q-76 -72 -176 -24Z" fill="{p}" {common}/>
<path d="M176 -24 Q174 96 78 104 Q-16 112 -18 -16 Q76 -72 176 -24Z" fill="{p}" {common}/>
<path d="M-16 -18 Q0 -40 16 -18" fill="none" stroke="{s}" stroke-width="14" stroke-linecap="round"/>
<path d="M-154 18 Q-112 -18 -58 8" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" opacity=".5"/>
<path d="M146 18 Q104 -18 50 8" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" opacity=".5"/>
<circle cx="-160" cy="-12" r="8" fill="{a}"/><circle cx="160" cy="-12" r="8" fill="{a}"/>
"""
    if kind == "organizer":
        return f"""
<ellipse cx="0" cy="150" rx="175" ry="22" fill="{s}" opacity=".18"/>
<rect x="-172" y="-118" width="344" height="236" rx="34" fill="{p}" {common}/>
<path d="M-146 -118 V-88 Q-146 -64 -120 -64 H120 Q146 -64 146 -88 V-118" fill="{s}" opacity=".55"/>
<path d="M-140 -64 Q0 -108 140 -64" fill="none" stroke="{a}" stroke-width="7" stroke-linecap="round"/>
<path d="M-92 -54 V92 Q-92 118 -66 118 H66 Q92 118 92 92 V-54" fill="none" stroke="{s}" stroke-width="5" stroke-dasharray="10 10" opacity=".8"/>
<rect x="-144" y="6" width="64" height="100" rx="16" fill="{s}" opacity=".55"/>
<rect x="-62" y="12" width="124" height="88" rx="18" fill="{s}" opacity=".32"/>
<path d="M-188 18 Q-120 70 -84 40 Q-40 4 0 42 Q40 80 82 42 Q122 8 188 34" fill="none" stroke="{a}" stroke-width="9" stroke-linecap="round"/>
<circle cx="-110" cy="58" r="7" fill="{a}"/><circle cx="110" cy="58" r="7" fill="{a}"/>
"""
    if kind == "smartphone":
        return f"""
<ellipse cx="0" cy="190" rx="132" ry="22" fill="{s}" opacity=".18"/>
<rect x="-118" y="-204" width="236" height="408" rx="42" fill="{s}" {common}/>
<rect x="-103" y="-188" width="206" height="376" rx="30" fill="{p}"/>
<rect x="-103" y="-188" width="206" height="376" rx="30" fill="url(#screen)" opacity=".8"/>
<rect x="-34" y="-180" width="68" height="17" rx="9" fill="{s}"/>
<circle cx="-74" cy="-118" r="11" fill="{a}"/><circle cx="-74" cy="-88" r="7" fill="#fff" opacity=".65"/>
<rect x="-74" y="-38" width="148" height="36" rx="12" fill="#fff" opacity=".26"/>
<rect x="-74" y="16" width="148" height="36" rx="12" fill="#fff" opacity=".18"/>
<rect x="-74" y="70" width="94" height="36" rx="12" fill="{a}" opacity=".85"/>
<rect x="-60" y="160" width="120" height="9" rx="5" fill="#fff" opacity=".7"/>
<path d="M-118 40 H-128 M118 40 H128" stroke="{a}" stroke-width="7" stroke-linecap="round"/>
"""
    if kind == "earbuds":
        return f"""
<ellipse cx="0" cy="145" rx="150" ry="22" fill="{s}" opacity=".18"/>
<rect x="-150" y="-34" width="300" height="176" rx="52" fill="{p}" {common}/>
<path d="M-126 -34 Q-126 -138 0 -138 Q126 -138 126 -34" fill="{s}" opacity=".55"/>
<path d="M-92 -92 Q0 -140 92 -92" fill="none" stroke="{a}" stroke-width="8" stroke-linecap="round"/>
<circle cx="0" cy="54" r="12" fill="{a}"/>
<g transform="translate(-78 -56) rotate(-18)">
  <rect x="-22" y="-36" width="44" height="76" rx="20" fill="#fff" opacity=".92"/>
  <rect x="-9" y="20" width="18" height="72" rx="9" fill="{s}"/>
  <circle cx="0" cy="-20" r="7" fill="{p}"/>
</g>
<g transform="translate(78 -56) rotate(18)">
  <rect x="-22" y="-36" width="44" height="76" rx="20" fill="#fff" opacity=".92"/>
  <rect x="-9" y="20" width="18" height="72" rx="9" fill="{s}"/>
  <circle cx="0" cy="-20" r="7" fill="{p}"/>
</g>
"""
    if kind == "smartwatch":
        return f"""
<ellipse cx="0" cy="180" rx="120" ry="20" fill="{s}" opacity=".18"/>
<path d="M-62 -200 H62 L48 -118 H-48Z" fill="{s}"/>
<path d="M-62 200 H62 L48 118 H-48Z" fill="{s}"/>
<rect x="-104" y="-126" width="208" height="252" rx="52" fill="{s}" {common}/>
<rect x="-86" y="-108" width="172" height="216" rx="38" fill="{p}"/>
<circle cx="0" cy="0" r="62" fill="none" stroke="{a}" stroke-width="12" opacity=".9"/>
<path d="M0 0 L0 -42 M0 0 L34 24" stroke="#fff" stroke-width="9" stroke-linecap="round"/>
<circle cx="0" cy="0" r="7" fill="{a}"/>
<rect x="104" y="-32" width="14" height="64" rx="7" fill="{a}"/>
<path d="M-54 -78 H54" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".6"/>
"""
    if kind == "adapter":
        return f"""
<ellipse cx="0" cy="126" rx="170" ry="22" fill="{s}" opacity=".18"/>
<path d="M-188 44 Q-150 -20 -94 -20" fill="none" stroke="{s}" stroke-width="18" stroke-linecap="round"/>
<rect x="-212" y="18" width="44" height="52" rx="10" fill="{s}"/>
<rect x="-76" y="-82" width="248" height="142" rx="28" fill="{p}" {common}/>
<rect x="-44" y="-58" width="52" height="42" rx="8" fill="{s}"/>
<rect x="22" y="-58" width="58" height="42" rx="8" fill="{s}"/>
<rect x="94" y="-58" width="44" height="42" rx="8" fill="{s}"/>
<text x="-18" y="-32" font-family="Arial, sans-serif" font-size="15" fill="#fff" text-anchor="middle">USB</text>
<text x="51" y="-32" font-family="Arial, sans-serif" font-size="15" fill="#fff" text-anchor="middle">HDMI</text>
<text x="116" y="-32" font-family="Arial, sans-serif" font-size="13" fill="#fff" text-anchor="middle">C</text>
<circle cx="-40" cy="40" r="8" fill="{a}"/><circle cx="0" cy="40" r="8" fill="{a}" opacity=".7"/><circle cx="40" cy="40" r="8" fill="{a}" opacity=".4"/>
"""
    if kind == "laptop":
        return f"""
<ellipse cx="0" cy="180" rx="210" ry="24" fill="{s}" opacity=".18"/>
<rect x="-184" y="-174" width="368" height="248" rx="20" fill="{s}" {common}/>
<rect x="-164" y="-154" width="328" height="208" rx="12" fill="{p}"/>
<rect x="-164" y="-154" width="328" height="208" rx="12" fill="url(#screen)" opacity=".7"/>
<path d="M-220 74 H220 L186 160 Q180 176 160 176 H-160 Q-180 176 -186 160Z" fill="{p}" {common}/>
<path d="M-120 100 H120 L108 132 H-108Z" fill="{s}" opacity=".65"/>
<path d="M-150 152 H150" stroke="{a}" stroke-width="5" stroke-linecap="round" opacity=".8"/>
<circle cx="0" cy="142" r="5" fill="{a}"/>
"""
    if kind == "monitor":
        return f"""
<ellipse cx="0" cy="190" rx="190" ry="24" fill="{s}" opacity=".18"/>
<rect x="-204" y="-154" width="408" height="264" rx="20" fill="{s}" {common}/>
<rect x="-184" y="-134" width="368" height="224" rx="12" fill="{p}"/>
<rect x="-184" y="-134" width="368" height="224" rx="12" fill="url(#screen)" opacity=".75"/>
<path d="M-38 110 H38 V158 H74 V178 H-74 V158 H-38Z" fill="{s}" {common}/>
<circle cx="0" cy="178" r="10" fill="{a}"/>
<path d="M-130 -74 H-40 M-130 -38 H0" stroke="#fff" stroke-width="8" stroke-linecap="round" opacity=".35"/>
"""
    if kind == "ssd":
        return f"""
<ellipse cx="0" cy="120" rx="172" ry="20" fill="{s}" opacity=".18"/>
<rect x="-186" y="-94" width="372" height="188" rx="24" fill="{p}" {common}/>
<rect x="-146" y="-58" width="194" height="116" rx="13" fill="#fff" opacity=".2"/>
<path d="M-122 -20 H-30 M-122 12 H-54" stroke="#fff" stroke-width="8" stroke-linecap="round" opacity=".8"/>
<rect x="92" y="-52" width="54" height="104" rx="8" fill="{s}"/>
<path d="M108 -36 V36 M126 -36 V36 M144 -36 V36" stroke="{a}" stroke-width="5"/>
<circle cx="64" cy="0" r="9" fill="{a}"/>
<path d="M-190 104 H-120 M-104 116 H-44" stroke="{a}" stroke-width="7" stroke-linecap="round" opacity=".7"/>
"""
    if kind == "router":
        return f"""
<ellipse cx="0" cy="132" rx="190" ry="20" fill="{s}" opacity=".18"/>
<path d="M-130 -66 V-186 M-46 -80 V-208 M46 -80 V-208 M130 -66 V-186" stroke="{s}" stroke-width="12" stroke-linecap="round"/>
<rect x="-190" y="-72" width="380" height="184" rx="28" fill="{p}" {common}/>
<path d="M-152 -24 H152" stroke="{s}" stroke-width="7" stroke-linecap="round" opacity=".7"/>
<circle cx="-120" cy="42" r="8" fill="{a}"/><circle cx="-88" cy="42" r="8" fill="{a}" opacity=".7"/>
<circle cx="-56" cy="42" r="8" fill="{a}" opacity=".4"/>
<path d="M40 20 Q80 -20 120 20" fill="none" stroke="{s}" stroke-width="8" stroke-linecap="round"/>
<path d="M54 52 Q80 20 106 52" fill="none" stroke="{a}" stroke-width="6" stroke-linecap="round"/>
"""
    if kind == "keyboard":
        return f"""
<ellipse cx="0" cy="128" rx="205" ry="20" fill="{s}" opacity=".18"/>
<rect x="-210" y="-92" width="420" height="184" rx="24" fill="{p}" {common}/>
<g fill="{s}" opacity=".82">
<rect x="-184" y="-64" width="34" height="28" rx="6"/><rect x="-140" y="-64" width="34" height="28" rx="6"/><rect x="-96" y="-64" width="34" height="28" rx="6"/><rect x="-52" y="-64" width="34" height="28" rx="6"/><rect x="-8" y="-64" width="34" height="28" rx="6"/><rect x="36" y="-64" width="34" height="28" rx="6"/><rect x="80" y="-64" width="34" height="28" rx="6"/><rect x="124" y="-64" width="60" height="28" rx="6"/>
<rect x="-184" y="-22" width="44" height="28" rx="6"/><rect x="-130" y="-22" width="34" height="28" rx="6"/><rect x="-86" y="-22" width="34" height="28" rx="6"/><rect x="-42" y="-22" width="34" height="28" rx="6"/><rect x="2" y="-22" width="34" height="28" rx="6"/><rect x="46" y="-22" width="34" height="28" rx="6"/><rect x="90" y="-22" width="34" height="28" rx="6"/><rect x="134" y="-22" width="50" height="28" rx="6"/>
<rect x="-184" y="20" width="56" height="28" rx="6"/><rect x="-118" y="20" width="34" height="28" rx="6"/><rect x="-74" y="20" width="34" height="28" rx="6"/><rect x="-30" y="20" width="176" height="28" rx="6"/><rect x="156" y="20" width="28" height="28" rx="6"/>
</g>
<circle cx="180" cy="58" r="6" fill="{a}"/>
"""
    if kind == "mouse":
        return f"""
<ellipse cx="0" cy="156" rx="132" ry="20" fill="{s}" opacity=".18"/>
<path d="M-128 20 Q-128 -136 -50 -158 Q0 -170 50 -158 Q128 -136 128 20 Q128 144 0 144 Q-128 144 -128 20Z" fill="{p}" {common}/>
<path d="M0 -154 V10" stroke="{s}" stroke-width="6" opacity=".75"/>
<rect x="-24" y="-100" width="48" height="76" rx="24" fill="{s}"/>
<rect x="-10" y="-86" width="20" height="38" rx="10" fill="{a}"/>
<path d="M-96 34 Q0 62 96 34" fill="none" stroke="{s}" stroke-width="7" stroke-linecap="round" opacity=".6"/>
<path d="M0 -16 V-16" stroke="{a}" stroke-width="10" stroke-linecap="round"/>
"""
    if kind == "tshirt":
        return f"""
<ellipse cx="0" cy="178" rx="160" ry="20" fill="{s}" opacity=".18"/>
<path d="M-84 -154 Q0 -196 84 -154 L178 -92 L126 -6 L86 -30 V176 Q0 196 -86 176 V-30 L-126 -6 L-178 -92Z" fill="{p}" {common}/>
<path d="M-58 -158 Q0 -108 58 -158" fill="none" stroke="{s}" stroke-width="14" stroke-linecap="round"/>
<path d="M-86 108 Q0 132 86 108" fill="none" stroke="{s}" stroke-width="6" opacity=".55"/>
<path d="M-44 -80 H44" stroke="{a}" stroke-width="7" stroke-linecap="round" opacity=".85"/>
<circle cx="0" cy="16" r="28" fill="{a}" opacity=".18"/>
"""
    if kind == "shirt":
        return f"""
<ellipse cx="0" cy="182" rx="158" ry="20" fill="{s}" opacity=".18"/>
<path d="M-84 -158 L-20 -118 L0 -138 L20 -118 L84 -158 L176 -76 L124 8 L86 -22 V178 Q0 198 -86 178 V-22 L-124 8 L-176 -76Z" fill="{p}" {common}/>
<path d="M-82 -156 L0 -92 L82 -156" fill="none" stroke="{s}" stroke-width="10" stroke-linejoin="round"/>
<path d="M0 -92 V170" stroke="{s}" stroke-width="5" opacity=".55"/>
<circle cx="0" cy="-40" r="6" fill="{a}"/><circle cx="0" cy="4" r="6" fill="{a}"/><circle cx="0" cy="48" r="6" fill="{a}"/>
<path d="M-58 -82 L-34 -66 M58 -82 L34 -66" stroke="{a}" stroke-width="5" stroke-linecap="round" opacity=".7"/>
"""
    if kind == "jeans":
        return f"""
<ellipse cx="0" cy="188" rx="132" ry="18" fill="{s}" opacity=".18"/>
<path d="M-122 -176 H122 L108 182 H28 L0 -18 L-28 182 H-108Z" fill="{p}" {common}/>
<path d="M-122 -176 Q0 -138 122 -176" fill="none" stroke="{s}" stroke-width="16"/>
<path d="M-84 -128 Q0 -90 84 -128" fill="none" stroke="{a}" stroke-width="6" opacity=".8"/>
<path d="M-84 -128 V-62 H-30 V-118 M84 -128 V-62 H30 V-118" fill="none" stroke="{a}" stroke-width="5" stroke-dasharray="8 7" opacity=".75"/>
<path d="M-58 -160 H-14 M14 -160 H58" stroke="{a}" stroke-width="5" stroke-linecap="round"/>
<circle cx="0" cy="-162" r="7" fill="{a}"/>
<path d="M-96 120 Q-54 140 -28 126 M96 120 Q54 140 28 126" fill="none" stroke="{a}" stroke-width="5" stroke-dasharray="8 7" opacity=".65"/>
"""
    if kind == "hoodie":
        return f"""
<ellipse cx="0" cy="184" rx="166" ry="20" fill="{s}" opacity=".18"/>
<path d="M-96 -160 Q0 -214 96 -160 L184 -92 L128 -2 L92 -28 V176 Q0 198 -92 176 V-28 L-128 -2 L-184 -92Z" fill="{p}" {common}/>
<path d="M-92 -156 Q0 -84 92 -156 Q46 -228 -46 -228 Q-92 -206 -92 -156Z" fill="{s}" opacity=".9"/>
<path d="M-60 -150 Q0 -84 60 -150" fill="none" stroke="{a}" stroke-width="7"/>
<path d="M-48 -92 V-12 M48 -92 V-12" stroke="{a}" stroke-width="7" stroke-linecap="round"/>
<circle cx="-48" cy="-6" r="6" fill="{a}"/><circle cx="48" cy="-6" r="6" fill="{a}"/>
<path d="M-72 46 Q0 22 72 46 V118 Q0 146 -72 118Z" fill="{s}" opacity=".45"/>
"""
    if kind == "polo":
        return f"""
<ellipse cx="0" cy="180" rx="158" ry="20" fill="{s}" opacity=".18"/>
<path d="M-86 -156 L-18 -112 L0 -132 L18 -112 L86 -156 L178 -80 L124 2 L88 -26 V176 Q0 196 -88 176 V-26 L-124 2 L-178 -80Z" fill="{p}" {common}/>
<path d="M-84 -154 L0 -88 L84 -154 L58 -124 L0 -102 L-58 -124Z" fill="{s}"/>
<path d="M0 -88 V30" stroke="{s}" stroke-width="6"/>
<circle cx="0" cy="-48" r="5" fill="{a}"/><circle cx="0" cy="-16" r="5" fill="{a}"/><circle cx="0" cy="16" r="5" fill="{a}"/>
<path d="M-46 -70 H-22 M46 -70 H22" stroke="{a}" stroke-width="5" stroke-linecap="round" opacity=".7"/>
"""
    if kind == "blouse":
        return f"""
<ellipse cx="0" cy="184" rx="168" ry="20" fill="{s}" opacity=".18"/>
<path d="M-70 -166 Q0 -206 70 -166 L172 -112 Q206 -34 156 10 L112 -18 V174 Q0 198 -112 174 V-18 L-156 10 Q-206 -34 -172 -112Z" fill="{p}" {common}/>
<path d="M-60 -162 Q0 -98 60 -162" fill="none" stroke="{s}" stroke-width="10"/>
<path d="M-112 84 Q0 114 112 84" fill="none" stroke="{a}" stroke-width="6" opacity=".7"/>
<path d="M-48 -94 Q0 -68 48 -94" fill="none" stroke="{a}" stroke-width="5" opacity=".8"/>
<path d="M-138 -54 Q-108 -20 -86 6 M138 -54 Q108 -20 86 6" fill="none" stroke="{s}" stroke-width="5" opacity=".5"/>
"""
    if kind == "sneaker":
        return f"""
<ellipse cx="0" cy="142" rx="206" ry="22" fill="{s}" opacity=".18"/>
<path d="M-198 62 Q-186 -38 -102 -58 L-36 -118 Q10 -152 46 -110 L70 -72 Q132 -52 178 -2 Q204 28 196 66 Q192 92 160 94 H-160 Q-200 92 -198 62Z" fill="{p}" {common}/>
<path d="M-198 60 Q0 106 196 60 Q192 100 160 104 H-160 Q-200 102 -198 60Z" fill="{s}"/>
<path d="M-86 -50 L-24 -102 M-54 -28 L8 -80 M-20 -6 L42 -58" stroke="#fff" stroke-width="8" stroke-linecap="round" opacity=".75"/>
<path d="M-120 26 Q-60 50 8 22 Q70 -4 132 18" fill="none" stroke="{a}" stroke-width="10" stroke-linecap="round"/>
<path d="M-160 60 H160" stroke="{a}" stroke-width="5" stroke-dasharray="10 8" opacity=".65"/>
"""
    if kind == "running-shoe":
        return f"""
<ellipse cx="0" cy="142" rx="208" ry="22" fill="{s}" opacity=".18"/>
<path d="M-204 52 Q-176 -24 -102 -44 L-26 -112 Q18 -150 58 -106 L86 -68 Q150 -42 188 8 Q208 38 196 68 Q188 94 154 96 H-164 Q-204 92 -204 52Z" fill="{p}" {common}/>
<path d="M-204 54 Q0 100 196 54 L192 74 Q184 102 150 104 H-158 Q-198 100 -202 74Z" fill="{s}"/>
<path d="M-116 10 Q-34 62 46 12 Q104 -22 168 6" fill="none" stroke="{a}" stroke-width="12" stroke-linecap="round"/>
<path d="M-78 -46 L-16 -96 M-42 -20 L20 -70" stroke="#fff" stroke-width="8" stroke-linecap="round" opacity=".72"/>
<path d="M-168 72 H168" stroke="{a}" stroke-width="5" stroke-dasharray="5 8" opacity=".7"/>
"""
    if kind == "casual-shoe":
        return f"""
<ellipse cx="0" cy="142" rx="200" ry="22" fill="{s}" opacity=".18"/>
<path d="M-194 40 Q-180 -30 -110 -48 L-46 -92 Q0 -120 40 -84 L74 -54 Q132 -34 174 4 Q200 28 194 60 Q188 90 156 92 H-158 Q-196 88 -194 40Z" fill="{p}" {common}/>
<path d="M-194 54 Q0 96 194 54 Q190 88 156 94 H-158 Q-196 90 -194 54Z" fill="{s}"/>
<path d="M-86 -44 Q-30 -18 20 -52 Q68 -84 116 -52" fill="none" stroke="{a}" stroke-width="8" stroke-linecap="round"/>
<path d="M-118 -16 Q-60 18 6 -8" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".7"/>
<circle cx="126" cy="8" r="12" fill="{a}"/>
"""
    if kind == "sandals":
        return f"""
<ellipse cx="0" cy="150" rx="180" ry="22" fill="{s}" opacity=".18"/>
<path d="M-188 34 Q-176 116 -112 132 Q0 154 112 132 Q176 116 188 34 Q96 78 0 78 Q-96 78 -188 34Z" fill="{p}" {common}/>
<path d="M-188 34 Q-96 78 0 78 Q96 78 188 34" fill="none" stroke="{s}" stroke-width="12" stroke-linecap="round"/>
<path d="M-126 48 Q-92 -18 -34 10 Q0 28 6 66" fill="none" stroke="{a}" stroke-width="18" stroke-linecap="round"/>
<path d="M126 48 Q92 -18 34 10 Q0 28 -6 66" fill="none" stroke="{a}" stroke-width="18" stroke-linecap="round"/>
<rect x="-24" y="24" width="48" height="32" rx="10" fill="{s}"/>
<circle cx="0" cy="40" r="7" fill="{a}"/>
"""
    if kind == "blender":
        return f"""
<ellipse cx="0" cy="186" rx="132" ry="20" fill="{s}" opacity=".18"/>
<path d="M-92 72 H92 L76 172 Q72 188 56 188 H-56 Q-72 188 -76 172Z" fill="{s}" {common}/>
<rect x="-76" y="-132" width="152" height="210" rx="28" fill="{p}" {common}/>
<path d="M-76 -132 Q-64 -196 0 -196 Q64 -196 76 -132Z" fill="{s}"/>
<rect x="-52" y="-166" width="104" height="18" rx="9" fill="{a}" opacity=".8"/>
<path d="M-46 -82 Q0 -116 46 -82 M-46 -28 Q0 -62 46 -28" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" opacity=".38"/>
<circle cx="0" cy="124" r="24" fill="{p}"/>
<circle cx="-30" cy="112" r="7" fill="{a}"/><circle cx="0" cy="112" r="7" fill="{a}" opacity=".7"/><circle cx="30" cy="112" r="7" fill="{a}" opacity=".4"/>
<path d="M-48 86 H48" stroke="{a}" stroke-width="6" stroke-linecap="round" opacity=".8"/>
"""
    if kind == "pan":
        return f"""
<ellipse cx="0" cy="150" rx="170" ry="20" fill="{s}" opacity=".18"/>
<path d="M-162 90 L-38 34" stroke="{s}" stroke-width="34" stroke-linecap="round"/>
<path d="M-188 100 L-152 84" stroke="{a}" stroke-width="18" stroke-linecap="round"/>
<circle cx="34" cy="16" r="124" fill="{p}" {common}/>
<circle cx="34" cy="16" r="94" fill="{s}" opacity=".5"/>
<circle cx="34" cy="16" r="94" fill="none" stroke="{a}" stroke-width="6" opacity=".7"/>
<path d="M-42 -34 Q34 -76 110 -34" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" opacity=".4"/>
<path d="M-154 66 L-116 48" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".4"/>
"""
    if kind == "storage":
        return f"""
<ellipse cx="0" cy="186" rx="166" ry="20" fill="{s}" opacity=".18"/>
<g stroke="{s}" stroke-width="6">
<rect x="-152" y="80" width="304" height="92" rx="20" fill="{p}"/>
<rect x="-136" y="46" width="272" height="36" rx="14" fill="{a}"/>
<rect x="-132" y="-30" width="264" height="92" rx="20" fill="{p}" opacity=".88"/>
<rect x="-116" y="-64" width="232" height="36" rx="14" fill="{a}" opacity=".88"/>
<rect x="-112" y="-134" width="224" height="86" rx="20" fill="{p}" opacity=".72"/>
<rect x="-96" y="-166" width="192" height="34" rx="14" fill="{a}" opacity=".72"/>
</g>
<path d="M-46 126 H46 M-40 10 H40 M-32 -104 H32" stroke="#fff" stroke-width="8" stroke-linecap="round" opacity=".5"/>
"""
    if kind == "diffuser":
        return f"""
<ellipse cx="0" cy="178" rx="130" ry="20" fill="{s}" opacity=".18"/>
<path d="M-112 148 Q-126 48 -82 6 Q-48 -26 -48 -72 H48 Q48 -26 82 6 Q126 48 112 148 Q0 184 -112 148Z" fill="{p}" {common}/>
<path d="M-46 -72 Q0 -104 46 -72" fill="none" stroke="{s}" stroke-width="12"/>
<ellipse cx="0" cy="122" rx="78" ry="22" fill="{a}" opacity=".28"/>
<path d="M-36 -108 Q-66 -154 -24 -190 M0 -116 Q-20 -174 30 -204 M36 -106 Q70 -144 42 -184" fill="none" stroke="{a}" stroke-width="7" stroke-linecap="round" opacity=".65"/>
<circle cx="0" cy="126" r="36" fill="{s}" opacity=".38"/>
<path d="M-10 126 H10 M0 116 V136" stroke="{a}" stroke-width="5" stroke-linecap="round"/>
"""
    if kind == "serum":
        return f"""
<ellipse cx="0" cy="180" rx="112" ry="20" fill="{s}" opacity=".18"/>
<rect x="-82" y="-58" width="164" height="222" rx="30" fill="{p}" {common}/>
<rect x="-58" y="-106" width="116" height="54" rx="14" fill="{s}"/>
<rect x="-34" y="-178" width="68" height="78" rx="16" fill="{s}"/>
<path d="M0 -178 V-118" stroke="{a}" stroke-width="8" stroke-linecap="round"/>
<rect x="-58" y="18" width="116" height="86" rx="12" fill="#fff" opacity=".2"/>
<path d="M-34 44 H34 M-28 68 H28" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".7"/>
<path d="M72 -124 Q108 -148 124 -116 Q100 -92 72 -124Z" fill="{a}"/>
<circle cx="112" cy="-68" r="9" fill="{a}" opacity=".55"/>
"""
    if kind == "shampoo":
        return f"""
<ellipse cx="0" cy="182" rx="104" ry="20" fill="{s}" opacity=".18"/>
<path d="M-72 168 Q-86 28 -62 -78 H62 Q86 28 72 168 Q0 190 -72 168Z" fill="{p}" {common}/>
<path d="M-62 -78 H62 L50 -128 H-50Z" fill="{s}" {common}/>
<rect x="-34" y="-158" width="68" height="34" rx="12" fill="{a}"/>
<rect x="-54" y="28" width="108" height="92" rx="12" fill="#fff" opacity=".2"/>
<path d="M-26 58 H26 M-20 82 H20" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".75"/>
<circle cx="0" cy="122" r="12" fill="{a}" opacity=".8"/>
"""
    if kind == "bodywash":
        return f"""
<ellipse cx="0" cy="182" rx="108" ry="20" fill="{s}" opacity=".18"/>
<path d="M-76 168 Q-90 26 -64 -74 H64 Q90 26 76 168 Q0 190 -76 168Z" fill="{p}" {common}/>
<rect x="-40" y="-128" width="80" height="56" rx="12" fill="{s}"/>
<path d="M-24 -128 V-172 Q-24 -190 -6 -190 H52 Q70 -190 70 -172 V-150" fill="none" stroke="{s}" stroke-width="18" stroke-linecap="round"/>
<path d="M52 -150 H84" stroke="{a}" stroke-width="18" stroke-linecap="round"/>
<rect x="-56" y="22" width="112" height="98" rx="12" fill="#fff" opacity=".2"/>
<path d="M-28 54 H28 M-22 78 H22" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".75"/>
<circle cx="0" cy="122" r="13" fill="{a}" opacity=".8"/>
"""
    if kind.startswith("book-"):
        icon = ""
        if kind == "book-code":
            icon = f'<path d="M-44 18 L-14 46 L-44 74 M14 18 L44 46 L14 74 M8 8 L-8 84" fill="none" stroke="{a}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>'
        elif kind == "book-web":
            icon = f'<circle cx="0" cy="46" r="40" fill="none" stroke="{a}" stroke-width="9"/><path d="M-40 46 H40 M0 6 Q28 46 0 86 M0 6 Q-28 46 0 86" fill="none" stroke="{a}" stroke-width="7"/>'
        elif kind == "book-wave":
            icon = f'<path d="M-64 56 Q-32 12 0 56 Q32 100 64 56 M-64 24 Q-32 -20 0 24 Q32 68 64 24" fill="none" stroke="{a}" stroke-width="9" stroke-linecap="round"/>'
        else:
            icon = f'<path d="M0 8 Q-58 20 -52 66 Q-28 92 0 70 Q28 92 52 66 Q58 20 0 8Z" fill="{a}" opacity=".85"/><path d="M0 70 V92" stroke="{a}" stroke-width="8" stroke-linecap="round"/><path d="M-18 112 L0 92 L18 112" fill="none" stroke="{a}" stroke-width="7" stroke-linecap="round"/>'
        return f"""
<ellipse cx="0" cy="168" rx="162" ry="20" fill="{s}" opacity=".18"/>
<rect x="-144" y="-174" width="288" height="340" rx="22" fill="{p}" {common}/>
<rect x="-144" y="-174" width="44" height="340" rx="18" fill="{s}"/>
<rect x="104" y="-174" width="40" height="340" rx="8" fill="#fff" opacity=".22"/>
<path d="M-100 -174 V166" stroke="#fff" stroke-width="5" opacity=".3"/>
<path d="M-76 -126 H84 M-76 -94 H54" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".8"/>
{icon}
<path d="M-72 140 H72" stroke="{a}" stroke-width="6" stroke-linecap="round" opacity=".65"/>
"""
    if kind == "dumbbell":
        return f"""
<ellipse cx="0" cy="140" rx="206" ry="22" fill="{s}" opacity=".18"/>
<rect x="-140" y="-20" width="280" height="40" rx="20" fill="{s}" {common}/>
<rect x="-214" y="-82" width="50" height="164" rx="20" fill="{p}" {common}/>
<rect x="-158" y="-104" width="42" height="208" rx="18" fill="{p}" {common}/>
<rect x="116" y="-104" width="42" height="208" rx="18" fill="{p}" {common}/>
<rect x="164" y="-82" width="50" height="164" rx="20" fill="{p}" {common}/>
<path d="M-184 -54 V54 M-136 -72 V72 M136 -72 V72 M184 -54 V54" stroke="{a}" stroke-width="7" stroke-linecap="round" opacity=".7"/>
<circle cx="0" cy="0" r="16" fill="{a}" opacity=".55"/>
"""
    if kind == "yoga-mat":
        return f"""
<ellipse cx="0" cy="150" rx="202" ry="24" fill="{s}" opacity=".18"/>
<g transform="rotate(-18)">
<rect x="-152" y="40" width="304" height="88" rx="44" fill="{p}" {common}/>
<ellipse cx="152" cy="84" rx="26" ry="44" fill="{s}"/>
<ellipse cx="152" cy="84" rx="14" ry="27" fill="{a}" opacity=".7"/>
<path d="M-118 52 V116 M-86 46 V122 M-54 44 V124" stroke="{a}" stroke-width="8" stroke-linecap="round" opacity=".55"/>
</g>
<path d="M-126 8 Q-66 -44 12 6 Q80 52 142 4" fill="none" stroke="{s}" stroke-width="16" stroke-linecap="round"/>
<rect x="-54" y="-112" width="108" height="36" rx="18" fill="{a}" opacity=".85"/>
"""
    if kind == "cricket-bat":
        return f"""
<ellipse cx="0" cy="184" rx="132" ry="20" fill="{s}" opacity=".18"/>
<g transform="rotate(18)">
<path d="M-46 -210 H46 L64 72 Q64 142 0 142 Q-64 142 -64 72Z" fill="{p}" {common}/>
<rect x="-28" y="-246" width="56" height="60" rx="18" fill="{s}"/>
<path d="M-18 -226 H18 M-18 -202 H18 M-18 -178 H18" stroke="{a}" stroke-width="7" stroke-linecap="round"/>
<path d="M-42 72 Q0 56 42 72" fill="none" stroke="{a}" stroke-width="7" opacity=".7"/>
</g>
<circle cx="118" cy="92" r="38" fill="{a}" {common}/>
<path d="M88 68 Q118 96 148 68" fill="none" stroke="{s}" stroke-width="5" opacity=".7"/>
"""
    if kind == "football":
        return f"""
<ellipse cx="0" cy="160" rx="142" ry="20" fill="{s}" opacity=".18"/>
<circle cx="0" cy="0" r="148" fill="#fff" {common}/>
<path d="M0 -148 A148 148 0 0 1 128 74 L54 18 L0 -58 L-54 18 L-128 74 A148 148 0 0 1 0 -148Z" fill="{p}" opacity=".18"/>
<path d="M0 -64 L62 -20 L38 54 H-38 L-62 -20Z" fill="{s}"/>
<path d="M0 -64 V-148 M62 -20 L128 -74 M38 54 L74 128 M-38 54 L-74 128 M-62 -20 L-128 -74" stroke="{s}" stroke-width="8"/>
<path d="M-38 54 Q0 78 38 54" fill="none" stroke="{a}" stroke-width="7" opacity=".7"/>
<circle cx="0" cy="0" r="148" fill="none" stroke="{a}" stroke-width="5" opacity=".45"/>
"""
    if kind == "coffee":
        return f"""
<ellipse cx="0" cy="180" rx="102" ry="20" fill="{s}" opacity=".18"/>
<path d="M-66 168 Q-82 12 -58 -70 H58 Q82 12 66 168 Q0 190 -66 168Z" fill="{p}" {common}/>
<rect x="-42" y="-126" width="84" height="56" rx="12" fill="{s}"/>
<rect x="-30" y="-158" width="60" height="32" rx="10" fill="{a}"/>
<rect x="-54" y="22" width="108" height="96" rx="12" fill="#fff" opacity=".22"/>
<path d="M-28 54 H28 M-22 78 H22 M-16 102 H16" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".8"/>
<path d="M34 -98 Q70 -126 88 -96 Q66 -72 34 -98Z" fill="{a}" opacity=".8"/>
"""
    if kind == "snack-bag":
        return f"""
<ellipse cx="0" cy="180" rx="130" ry="20" fill="{s}" opacity=".18"/>
<path d="M-124 -118 L-96 -84 L-68 -118 L-40 -84 L-12 -118 L16 -84 L44 -118 L72 -84 L100 -118 L124 -84 L108 168 Q0 190 -108 168Z" fill="{p}" {common}/>
<path d="M-108 18 Q0 44 108 18 V92 Q0 118 -108 92Z" fill="#fff" opacity=".22"/>
<text x="0" y="68" text-anchor="middle" font-family="Arial, sans-serif" font-size="28" font-weight="700" fill="{a}">CRUNCH</text>
<path d="M-62 -38 Q0 -66 62 -38" fill="none" stroke="{a}" stroke-width="7" stroke-linecap="round" opacity=".8"/>
<circle cx="-72" cy="118" r="12" fill="{a}" opacity=".8"/><circle cx="0" cy="130" r="10" fill="{a}" opacity=".55"/><circle cx="70" cy="116" r="13" fill="{a}" opacity=".7"/>
"""
    if kind == "rice-sack":
        return f"""
<ellipse cx="0" cy="182" rx="142" ry="20" fill="{s}" opacity=".18"/>
<path d="M-112 168 Q-146 22 -76 -74 Q-50 -110 0 -110 Q50 -110 76 -74 Q146 22 112 168 Q0 194 -112 168Z" fill="{p}" {common}/>
<path d="M-76 -74 Q-48 -128 0 -116 Q48 -128 76 -74" fill="none" stroke="{s}" stroke-width="16" stroke-linecap="round"/>
<path d="M-52 -92 Q0 -124 52 -92" fill="none" stroke="{a}" stroke-width="8" stroke-linecap="round"/>
<rect x="-62" y="16" width="124" height="92" rx="12" fill="#fff" opacity=".22"/>
<text x="0" y="60" text-anchor="middle" font-family="Arial, sans-serif" font-size="24" font-weight="700" fill="{a}">RICE</text>
<text x="0" y="90" text-anchor="middle" font-family="Arial, sans-serif" font-size="17" fill="{s}">BASMATI 5KG</text>
<path d="M82 124 Q110 104 128 128 Q110 150 82 124Z" fill="{a}" opacity=".8"/>
"""
    # Safe fallback: never emit an empty glyph.
    return f'<rect x="-130" y="-130" width="260" height="260" rx="42" fill="{p}" {common}/>'


def _build_svg(product, variant: str) -> str:
    rel, title, kind, palette_index, detail, _ = product
    primary, secondary, accent = PALETTES[palette_index % len(PALETTES)]
    bg_start, bg_end = BACKGROUNDS[palette_index % len(BACKGROUNDS)]
    title_esc = _escape(title)
    detail_esc = _escape(detail)
    category = rel.split("/", 1)[0].replace("-", " ").title()

    if variant == "base":
        transform = "translate(400 376)"
        badge = "FRONT VIEW"
        decor = f'<circle cx="120" cy="120" r="150" fill="{primary}" opacity=".07"/><circle cx="690" cy="690" r="190" fill="{accent}" opacity=".08"/>'
        body = f'<g transform="{transform}">{_glyph(kind, primary, secondary, accent)}</g>'
        note = ""
    elif variant == "alt":
        transform = "translate(410 372) scale(-0.88 0.88) rotate(8)"
        badge = "ALTERNATE VIEW"
        decor = (
            f'<path d="M0 620 L220 820 M80 540 L300 760 M160 460 L380 680 M240 380 L460 600" '
            f'stroke="{primary}" stroke-width="26" opacity=".08"/>'
            f'<circle cx="660" cy="150" r="170" fill="{accent}" opacity=".09"/>'
        )
        body = f'<g transform="{transform}">{_glyph(kind, primary, secondary, accent)}</g>'
        note = f'<path d="M694 118 v86 M651 161 h86" stroke="{accent}" stroke-width="8" stroke-linecap="round" opacity=".7"/>'
    else:
        # Detail/zoom view: clip a magnified region, add a focus ring and callout.
        transform = "translate(392 386) scale(1.62) translate(-18 -18)"
        badge = "DETAIL VIEW"
        decor = f'<circle cx="400" cy="380" r="284" fill="{primary}" opacity=".06"/>'
        body = (
            f'<g clip-path="url(#zoom)"><g transform="{transform}">{_glyph(kind, primary, secondary, accent)}</g></g>'
            f'<circle cx="400" cy="380" r="248" fill="none" stroke="{secondary}" stroke-width="6" opacity=".35"/>'
            f'<path d="M400 112 V150 M400 610 V648 M132 380 H170 M630 380 H668" stroke="{accent}" stroke-width="7" stroke-linecap="round" opacity=".8"/>'
            f'<circle cx="400" cy="380" r="12" fill="none" stroke="{accent}" stroke-width="5"/>'
        )
        note = (
            f'<g transform="translate(400 690)">'
            f'<rect x="-286" y="-28" width="572" height="56" rx="28" fill="{secondary}" opacity=".9"/>'
            f'<text x="0" y="8" text-anchor="middle" font-family="Arial, sans-serif" font-size="22" '
            f'font-weight="600" fill="#ffffff">{detail_esc}</text></g>'
        )

    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800" role="img" aria-labelledby="title desc">
<title id="title">{title_esc}</title>
<desc id="desc">Local illustration of {title_esc} ({badge.lower()}).</desc>
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="{bg_start}"/>
    <stop offset="1" stop-color="{bg_end}"/>
  </linearGradient>
  <linearGradient id="screen" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="{accent}" stop-opacity=".55"/>
    <stop offset="1" stop-color="#ffffff" stop-opacity=".08"/>
  </linearGradient>
  <clipPath id="zoom"><circle cx="400" cy="380" r="248"/></clipPath>
</defs>
<rect width="800" height="800" fill="url(#bg)"/>
{decor}
<text x="48" y="58" font-family="Arial, sans-serif" font-size="17" font-weight="700" letter-spacing="3" fill="{secondary}" opacity=".72">{category.upper()}</text>
<text x="752" y="58" text-anchor="end" font-family="Arial, sans-serif" font-size="15" font-weight="700" letter-spacing="2" fill="{primary}" opacity=".65">{badge}</text>
{body}
{note}
<text x="400" y="754" text-anchor="middle" font-family="Arial, sans-serif" font-size="28" font-weight="700" fill="{secondary}">{title_esc}</text>
<text x="400" y="782" text-anchor="middle" font-family="Arial, sans-serif" font-size="15" letter-spacing="3" fill="{secondary}" opacity=".55">SHOPSPHERE LOCAL ASSET</text>
</svg>
"""


def _escape(value: str) -> str:
    return (
        value.replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
    )


def _validate_svg(content: str, path: Path) -> None:
    if not content.lstrip().startswith("<svg"):
        raise ValueError(f"{path}: generated content is not an SVG document")
    root = ElementTree.fromstring(content)
    if not root.tag.endswith("svg"):
        raise ValueError(f"{path}: root element is not <svg>")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="verify assets without writing")
    args = parser.parse_args()

    missing: list[Path] = []
    invalid: list[Path] = []
    written = 0
    for product in PRODUCTS:
        rel, _title, _kind, _palette, _detail, variants = product
        for variant in variants:
            suffix = "" if variant == "base" else f"-{variant}"
            path = IMAGES_DIR / f"{rel}{suffix}.svg"
            content = _build_svg(product, variant)
            _validate_svg(content, path)
            if args.check:
                if not path.exists():
                    missing.append(path)
                    continue
                try:
                    _validate_svg(path.read_text(encoding="utf-8"), path)
                except Exception:
                    invalid.append(path)
                continue
            if path.suffix.lower() != ".svg":
                raise SystemExit(f"Refusing to write non-SVG asset: {path}")
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(content, encoding="utf-8")
            written += 1

    if args.check:
        print(f"Checked {len(PRODUCTS)} products")
        for path in missing:
            print(f"MISSING {path}")
        for path in invalid:
            print(f"INVALID {path}")
        return 1 if missing or invalid else 0

    print(f"Wrote {written} valid SVG files under {IMAGES_DIR}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
