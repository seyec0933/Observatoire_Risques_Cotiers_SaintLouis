# -*- coding: utf-8 -*-
"""
LANGUE DE BARBARIE - CALCUL DU DELTA NDVI ET VULNERABILITE COTIERE
Script adapte a l'arborescence du depot GitHub :
Observatoire_Risques_Cotiers_SaintLouis/Données/

A executer depuis le depot local :
    python scripts/Calcul_DeltaNDVI_Vulnerabilite_Cotiere.py

Dependances : geopandas, rasterio, numpy, pandas, shapely.
"""

from pathlib import Path
import gzip
import shutil
import tempfile
import numpy as np
import pandas as pd
import geopandas as gpd
import rasterio
from rasterio.warp import reproject, Resampling

# ============================================================
# 1. CHEMINS EXACTS DES FICHIERS DU DEPOT
# ============================================================

RACINE = Path(__file__).resolve().parent.parent
DOSSIER_DONNEES = RACINE / "Données"
DOSSIER_SORTIE = DOSSIER_DONNEES / "Resultats_Vulnerabilite"

NDVI_2015 = DOSSIER_DONNEES / "NDVI_Langue_Barbarie_2015_20m (2).tif"
NDVI_2025 = DOSSIER_DONNEES / "NDVI_Langue_Barbarie_2025_20m.tif"
TRANSECTS_GZ = DOSSIER_DONNEES / "Transects_EPR_LRR.geojson.gz"

# Le script detecte le champ EPR. Si la detection echoue, indique ici
# le nom exact du champ EPR apres lecture des champs affiches.
CHAMP_EPR = None

# Parametres d'echantillonnage et de ponderation
PAS_ECHANTILLONNAGE_M = 20
POIDS_EROSION = 0.60
POIDS_VEGETATION = 0.40

# Seuils EPR (m/an) : recul negatif = erosion
SEUIL_EROSION_FORTE = -1.0
SEUIL_EROSION_MODEREE = -0.2

# Seuils de perte du NDVI (NDVI 2025 - NDVI 2015)
SEUIL_PERTE_FORTE = -0.15
SEUIL_PERTE_MODEREE = -0.05

# ============================================================
# 2. FONCTIONS
# ============================================================

def verifier(path):
    if not path.exists():
        raise FileNotFoundError(f"Fichier introuvable : {path}")

def lire_transects_gz(path):
    """Decompresse temporairement le GeoJSON.GZ puis le lit avec GeoPandas."""
    temp_dir = Path(tempfile.mkdtemp(prefix="transects_"))
    geojson_temp = temp_dir / "Transects_EPR_LRR.geojson"
    with gzip.open(path, "rb") as src, open(geojson_temp, "wb") as dst:
        shutil.copyfileobj(src, dst)
    gdf_temp = gpd.read_file(geojson_temp)
    shutil.rmtree(temp_dir, ignore_errors=True)
    return gdf_temp

def normaliser_ndvi(array, nodata):
    arr = array.astype("float32")
    if nodata is not None:
        arr[arr == nodata] = np.nan
    valides = arr[np.isfinite(arr)]
    if valides.size and np.nanpercentile(valides, 99) > 2:
        arr = arr / 10000.0
    arr[(arr < -1.1) | (arr > 1.1)] = np.nan
    return arr

def trouver_champ_epr(gdf):
    if CHAMP_EPR is not None:
        if CHAMP_EPR not in gdf.columns:
            raise ValueError(f"Champ {CHAMP_EPR!r} absent. Champs disponibles : {list(gdf.columns)}")
        return CHAMP_EPR

    candidats = ["EPR", "epr", "EPR_m_an", "EPR_rate", "epr_rate",
                 "rate_EPR", "rate", "rate_time", "slope", "EPR_mean"]
    for nom in candidats:
        if nom in gdf.columns:
            return nom

    possibles = [c for c in gdf.columns if c != gdf.geometry.name and
                 any(k in c.lower() for k in ("epr", "rate", "taux"))]
    if possibles:
        return possibles[0]

    raise ValueError(
        "Champ EPR non detecte. Champs disponibles : "
        + ", ".join(map(str, gdf.columns))
        + ". Renseignez CHAMP_EPR au debut du script."
    )

def score_erosion(v):
    if pd.isna(v): return np.nan
    if v < SEUIL_EROSION_FORTE: return 3
    if v < SEUIL_EROSION_MODEREE: return 2
    if v <= 0.2: return 1
    return 0

def score_vegetation(v):
    if pd.isna(v): return np.nan
    if v <= SEUIL_PERTE_FORTE: return 3
    if v <= SEUIL_PERTE_MODEREE: return 2
    if v < 0: return 1
    return 0

def classe_vulnerabilite(v):
    if pd.isna(v): return "Non déterminée"
    if v < 0.75: return "Faible"
    if v < 1.50: return "Modérée"
    if v < 2.25: return "Élevée"
    return "Très élevée"

# ============================================================
# 3. VERIFICATION
# ============================================================

for f in (NDVI_2015, NDVI_2025, TRANSECTS_GZ):
    verifier(f)

DOSSIER_SORTIE.mkdir(parents=True, exist_ok=True)

# ============================================================
# 4. CALCUL DELTA NDVI : 2025 - 2015
#    La grille 2025 sert de grille de reference.
# ============================================================

with rasterio.open(NDVI_2015) as src15, rasterio.open(NDVI_2025) as src25:
    if src15.crs is None or src25.crs is None:
        raise ValueError("Un des rasters NDVI n'a pas de SCR/CRS defini.")

    ndvi15 = normaliser_ndvi(src15.read(1), src15.nodata)
    ndvi25 = normaliser_ndvi(src25.read(1), src25.nodata)

    ndvi15_aligne = np.full((src25.height, src25.width), np.nan, dtype="float32")
    reproject(
        source=ndvi15,
        destination=ndvi15_aligne,
        src_transform=src15.transform,
        src_crs=src15.crs,
        src_nodata=np.nan,
        dst_transform=src25.transform,
        dst_crs=src25.crs,
        dst_nodata=np.nan,
        resampling=Resampling.bilinear
    )

    delta = ndvi25 - ndvi15_aligne
    delta[~np.isfinite(delta)] = -9999.0

    profil = src25.profile.copy()
    profil.update(dtype="float32", count=1, nodata=-9999.0, compress="deflate")

    chemin_delta = DOSSIER_SORTIE / "Delta_NDVI_2015_2025.tif"
    with rasterio.open(chemin_delta, "w", **profil) as dst:
        dst.write(delta.astype("float32"), 1)

    crs_raster = src25.crs

print("Delta NDVI enregistre :", chemin_delta)

# ============================================================
# 5. CHARGEMENT DES TRANSECTS ET IDENTIFICATION DU CHAMP EPR
# ============================================================

gdf = lire_transects_gz(TRANSECTS_GZ)
if gdf.empty:
    raise ValueError("Le fichier de transects ne contient aucune entite.")
if gdf.crs is None:
    raise ValueError("Les transects n'ont pas de SCR/CRS defini.")

champ_epr = trouver_champ_epr(gdf)
print("Champs disponibles :", list(gdf.columns))
print("Champ EPR utilise :", champ_epr)

gdf["EPR_utilise_m_an"] = pd.to_numeric(gdf[champ_epr], errors="coerce")

# UTM 28N : distances en metres pour la Langue de Barbarie
gdf_m = gdf.to_crs("EPSG:32628")
gdf_raster = gdf_m.to_crs(crs_raster)

# ============================================================
# 6. ECHANTILLONNAGE DU DELTA LE LONG DES TRANSECTS
# ============================================================

moyennes_delta = []
points_sortie = []

with rasterio.open(chemin_delta) as src:
    for idx, geom in enumerate(gdf_raster.geometry):
        if geom is None or geom.is_empty:
            moyennes_delta.append(np.nan)
            continue

        n = max(2, int(np.ceil(geom.length / PAS_ECHANTILLONNAGE_M)) + 1)
        distances = np.linspace(0, geom.length, n)
        valeurs = []

        for distance in distances:
            pt = geom.interpolate(float(distance))
            valeur = next(src.sample([(pt.x, pt.y)]))[0]
            if np.isfinite(valeur) and valeur != src.nodata:
                valeurs.append(float(valeur))
                points_sortie.append({
                    "id_transect": int(idx),
                    "distance_m": float(distance),
                    "delta_ndvi": float(valeur),
                    "geometry": pt
                })

        moyennes_delta.append(float(np.mean(valeurs)) if valeurs else np.nan)

gdf_m["Delta_NDVI_moyen"] = moyennes_delta

# ============================================================
# 7. INDICE ET CLASSES DE VULNERABILITE
# ============================================================

gdf_m["Score_erosion"] = gdf_m["EPR_utilise_m_an"].apply(score_erosion)
gdf_m["Score_perte_vegetation"] = gdf_m["Delta_NDVI_moyen"].apply(score_vegetation)

# Si l'un des deux indicateurs manque, l'indice reste non determine :
# on ne remplace pas une donnee manquante par un score nul.
gdf_m["Indice_vulnerabilite"] = (
    POIDS_EROSION * gdf_m["Score_erosion"]
    + POIDS_VEGETATION * gdf_m["Score_perte_vegetation"]
)
gdf_m.loc[
    gdf_m["Score_erosion"].isna() | gdf_m["Score_perte_vegetation"].isna(),
    "Indice_vulnerabilite"
] = np.nan

gdf_m["Classe_vulnerabilite"] = gdf_m["Indice_vulnerabilite"].apply(classe_vulnerabilite)

gdf_m["Evolution_vegetation"] = np.select(
    [
        gdf_m["Delta_NDVI_moyen"] <= SEUIL_PERTE_FORTE,
        (gdf_m["Delta_NDVI_moyen"] > SEUIL_PERTE_FORTE) &
        (gdf_m["Delta_NDVI_moyen"] <= SEUIL_PERTE_MODEREE),
        (gdf_m["Delta_NDVI_moyen"] > SEUIL_PERTE_MODEREE) &
        (gdf_m["Delta_NDVI_moyen"] < 0),
        gdf_m["Delta_NDVI_moyen"] >= 0
    ],
    ["Forte diminution", "Diminution moderee", "Legere diminution",
     "Stable ou augmentation"],
    default="Non determinee"
)

# ============================================================
# 8. EXPORTS POUR QGIS
# ============================================================

sortie_transects = DOSSIER_SORTIE / "Transects_Vulnerabilite.geojson"
gdf_m.to_crs("EPSG:4326").to_file(sortie_transects, driver="GeoJSON")

if points_sortie:
    pts = gpd.GeoDataFrame(points_sortie, geometry="geometry", crs=crs_raster)
    pts.to_crs("EPSG:4326").to_file(
        DOSSIER_SORTIE / "Points_Echantillonnage_NDVI.geojson",
        driver="GeoJSON"
    )

pd.DataFrame(gdf_m.drop(columns="geometry")).to_csv(
    DOSSIER_SORTIE / "Vulnerabilite_Cotiere_Transects.csv",
    index=False, encoding="utf-8-sig"
)

print("\n========== TRAITEMENT TERMINE ==========")
print("Nombre de transects :", len(gdf_m))
print("Transects sans delta NDVI :", int(gdf_m["Delta_NDVI_moyen"].isna().sum()))
print("\nRepartition des classes :")
print(gdf_m["Classe_vulnerabilite"].value_counts(dropna=False))
print("\nResultats :", DOSSIER_SORTIE)
print("- Delta_NDVI_2015_2025.tif")
print("- Transects_Vulnerabilite.geojson")
print("- Points_Echantillonnage_NDVI.geojson")
print("- Vulnerabilite_Cotiere_Transects.csv")
print("\nNote : indice relatif fonde sur EPR et delta NDVI uniquement ;")
print("il ne represente pas a lui seul le risque de submersion marine.")
