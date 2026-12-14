#!/usr/bin/env python3
"""Croisement NDVI 2015-2025 et EPR par transect - Langue de Barbarie."""
import csv
import gzip
import json
from pathlib import Path

import numpy as np
import rasterio
from pyproj import Transformer
from shapely.geometry import Point, shape, mapping

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"

# Noms exacts des fichiers actuellement présents dans le dépôt.
NDVI_2015 = DATA / "NDVI_Langue_Barbarie_2015_20m (2).tif"
NDVI_2025 = DATA / "NDVI_Langue_Barbarie_2025_20m.tif"
TRANSECTS = DATA / "Transects_EPR_LRR.geojson.gz"

OUT_DELTA = DATA / "Evolution_NDVI_2015_2025_calculee.tif"
OUT_POINTS = DATA / "Vulnerabilite_Langue_Barbarie_2015_2025.geojson"
OUT_CSV = DATA / "Statistiques_Vulnerabilite_2015_2025.csv"


def classer_epr(v):
    # Score élevé = vulnérabilité plus forte.
    if v <= -1.0:
        return 5.0, "Forte erosion"
    if v < -0.2:
        return 4.0, "Erosion moderee"
    if v <= 0.2:
        return 3.0, "Stabilite"
    if v <= 1.0:
        return 2.0, "Accretion moderee"
    return 1.0, "Forte accretion"


def classer_delta(v):
    # La perte de végétation augmente le score de vulnérabilité.
    if v < -0.10:
        return 5.0, "Regression vegetation"
    if v <= 0.10:
        return 3.0, "Stabilite vegetation"
    return 1.0, "Progression vegetation"


def classer_vulnerabilite(score):
    if score < 1.8:
        return "Faible"
    if score < 2.6:
        return "Moderee"
    if score < 3.4:
        return "Elevee"
    if score < 4.2:
        return "Tres elevee"
    return "Critique"


def lire_raster(path):
    ds = rasterio.open(path)
    if ds.crs is None:
        ds.close()
        raise ValueError(f"SCR absent dans {path.name}")
    return ds


def lire_valeurs_valides(ds, coords):
    """Retourne des valeurs NDVI en tenant compte du masque et du scale."""
    valeurs = []
    for arr in ds.sample(coords, masked=True):
        px = arr[0]
        if np.ma.is_masked(px):
            continue
        v = float(px)
        # Appliquer le scale GeoTIFF (habituellement 1 pour les exports GEE float).
        scale = ds.scales[0] if ds.scales and ds.scales[0] not in (None, 0) else 1.0
        offset = ds.offsets[0] if ds.offsets and ds.offsets[0] is not None else 0.0
        v = v * float(scale) + float(offset)
        if np.isfinite(v) and -1.05 <= v <= 1.05:
            valeurs.append(v)
    return valeurs


def extraire_mediane_transect(geom, ds, transformer, n=11):
    """Echantillonne le long du transect entier; médiane des pixels NDVI valides."""
    points = [geom.interpolate(float(t), normalized=True)
              for t in np.linspace(0.05, 0.95, n)]
    coords = [transformer.transform(p.x, p.y) for p in points]
    vals = lire_valeurs_valides(ds, coords)
    return float(np.median(vals)) if vals else None


def main():
    for path in (NDVI_2015, NDVI_2025, TRANSECTS):
        if not path.exists():
            raise FileNotFoundError(f"Fichier manquant : {path}")

    print("Ouverture des deux rasters NDVI...")
    r15 = lire_raster(NDVI_2015)
    r25 = lire_raster(NDVI_2025)

    try:
        if (r15.crs != r25.crs or r15.width != r25.width
                or r15.height != r25.height or r15.transform != r25.transform):
            raise ValueError(
                "Les rasters 2015 et 2025 ne sont pas sur la même grille. "
                "Il faut les aligner dans QGIS avant le calcul."
            )

        a15 = r15.read(1, masked=True).astype("float32")
        a25 = r25.read(1, masked=True).astype("float32")

        # Les exports GEE NDVI sont normalement des valeurs flottantes entre -1 et +1.
        s15 = r15.scales[0] if r15.scales and r15.scales[0] not in (None, 0) else 1.0
        s25 = r25.scales[0] if r25.scales and r25.scales[0] not in (None, 0) else 1.0
        o15 = r15.offsets[0] if r15.offsets and r15.offsets[0] is not None else 0.0
        o25 = r25.offsets[0] if r25.offsets and r25.offsets[0] is not None else 0.0
        a15 = a15 * float(s15) + float(o15)
        a25 = a25 * float(s25) + float(o25)

        valid = (~np.ma.getmaskarray(a15) & ~np.ma.getmaskarray(a25)
                 & np.isfinite(a15.filled(np.nan))
                 & np.isfinite(a25.filled(np.nan)))
        v15 = np.asarray(a15.filled(np.nan))
        v25 = np.asarray(a25.filled(np.nan))
        valid &= (v15 >= -1.05) & (v15 <= 1.05)
        valid &= (v25 >= -1.05) & (v25 <= 1.05)

        delta = np.full((r15.height, r15.width), -9999.0, dtype="float32")
        delta[valid] = v25[valid] - v15[valid]

        profile = r15.profile.copy()
        profile.update(dtype="float32", count=1, nodata=-9999.0,
                       compress="deflate", predictor=3)
        with rasterio.open(OUT_DELTA, "w", **profile) as dst:
            dst.write(delta, 1)
        print(f"Raster ΔNDVI créé : {OUT_DELTA}")

        # GeoJSON des transects fourni en WGS84 (coordonnées longitude/latitude).
        with gzip.open(TRANSECTS, "rt", encoding="utf-8") as f:
            fc = json.load(f)
        feats = fc.get("features", [])
        if not feats:
            raise ValueError("Le fichier de transects ne contient aucune entité.")

        to_wgs84 = Transformer.from_crs(r15.crs, "EPSG:4326", always_xy=True)
        output = []
        compte_sans_epr = 0
        compte_sans_ndvi = 0

        print(f"Traitement de {len(feats)} transects...")
        for i, feat in enumerate(feats, 1):
            props = dict(feat.get("properties") or {})
            try:
                epr = float(props["EPR_m_an"])
            except (KeyError, TypeError, ValueError):
                compte_sans_epr += 1
                continue
            if not np.isfinite(epr) or not feat.get("geometry"):
                continue

            geom = shape(feat["geometry"])
            if geom.is_empty or geom.geom_type not in ("LineString", "MultiLineString"):
                continue

            # Le GeoJSON source peut contenir des coordonnées WGS84 ou UTM.
            # Les coordonnées hors des plages longitude/latitude sont traitées
            # comme déjà exprimées dans le SCR du raster (ici EPSG:32628).
            xmin, ymin, xmax, ymax = geom.bounds
            coords_are_lonlat = (
                abs(xmin) <= 180 and abs(xmax) <= 180
                and abs(ymin) <= 90 and abs(ymax) <= 90
            )
            if coords_are_lonlat:
                transformer15 = Transformer.from_crs("EPSG:4326", r15.crs, always_xy=True)
                transformer25 = Transformer.from_crs("EPSG:4326", r25.crs, always_xy=True)
            else:
                transformer15 = None
                transformer25 = None

            if transformer15 is None:
                # Géométrie déjà dans le SCR projeté des rasters.
                def extraire_direct(g, ds):
                    pts = [g.interpolate(float(t), normalized=True)
                           for t in np.linspace(0.05, 0.95, 11)]
                    vals = lire_valeurs_valides(ds, [(p.x, p.y) for p in pts])
                    return float(np.median(vals)) if vals else None
                n15 = extraire_direct(geom, r15)
                n25 = extraire_direct(geom, r25)
            else:
                n15 = extraire_mediane_transect(geom, r15, transformer15)
                n25 = extraire_mediane_transect(geom, r25, transformer25)
            if n15 is None or n25 is None:
                compte_sans_ndvi += 1
                continue

            d = n25 - n15
            se, ce = classer_epr(epr)
            sn, cn = classer_delta(d)
            score = 0.60 * se + 0.40 * sn
            classe = classer_vulnerabilite(score)

            mid = geom.interpolate(0.5, normalized=True)
            if coords_are_lonlat:
                mid_lon, mid_lat = mid.x, mid.y
            else:
                mid_lon, mid_lat = to_wgs84.transform(mid.x, mid.y)
            props.update({
                "NDVI_2015": round(n15, 4),
                "NDVI_2025": round(n25, 4),
                "Delta_NDVI": round(d, 4),
                "Classe_EPR_calc": ce,
                "Classe_vegetation": cn,
                "Score_EPR": se,
                "Score_NDVI": sn,
                "Score_vulnerabilite": round(score, 3),
                "Classe_vulnerabilite": classe,
                "Methode": "0.60*score_EPR + 0.40*score_Delta_NDVI",
                "Echantillonnage": "mediane de 11 points sur le transect entier"
            })
            output.append({
                "type": "Feature",
                "geometry": mapping(Point(mid_lon, mid_lat)),
                "properties": props
            })

            if i % 5000 == 0:
                print(f"Transects examinés : {i} / {len(feats)}")

        if not output:
            raise ValueError(
                "Aucun transect exploitable. Vérifier le champ EPR_m_an, "
                "le SCR WGS84 des transects et l'emprise des rasters."
            )

        result = {
            "type": "FeatureCollection",
            "name": "Vulnerabilite_Langue_Barbarie_2015_2025",
            "features": output
        }
        OUT_POINTS.write_text(json.dumps(result, ensure_ascii=False), encoding="utf-8")

        classes = ["Faible", "Moderee", "Elevee", "Tres elevee", "Critique"]
        counts = {c: sum(x["properties"]["Classe_vulnerabilite"] == c for x in output)
                  for c in classes}

        with OUT_CSV.open("w", newline="", encoding="utf-8-sig") as f:
            w = csv.writer(f, delimiter=";")
            w.writerow(["Classe de vulnerabilite", "Nombre de transects", "Pourcentage"])
            for c in classes:
                w.writerow([c, counts[c], round(100 * counts[c] / len(output), 2)])
            w.writerow(["TOTAL", len(output), 100.0])

        print("\n===== ANALYSE TERMINEE =====")
        print("Transects source :", len(feats))
        print("Transects traités :", len(output))
        print("Sans champ EPR exploitable :", compte_sans_epr)
        print("Sans NDVI valide sur les deux années :", compte_sans_ndvi)
        for c in classes:
            print(f"{c}: {counts[c]} ({100 * counts[c] / len(output):.2f} %)")
        print("Sorties :", OUT_DELTA, OUT_POINTS, OUT_CSV, sep="\n")

    finally:
        r15.close()
        r25.close()


if __name__ == "__main__":
    main()
