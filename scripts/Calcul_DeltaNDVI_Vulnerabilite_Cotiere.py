# -*- coding: utf-8 -*-
"""
OBSERVATOIRE COTIER - LANGUE DE BARBARIE (Saint-Louis, Sénégal)
Calcul du delta NDVI (2025 - 2015), croisement avec les transects EPR
et production d'un indice de vulnérabilité côtière.

Entrées attendues (à adapter dans CONFIG) :
- NDVI 2015 et NDVI 2025 : GeoTIFF mono-bande, valeurs NDVI entre -1 et 1
  (ou entiers mis à l'échelle, par exemple x 10000).
- Transects_EPR_LRR.geojson : transects avec un champ de taux EPR en m/an.
  Le script tente de détecter automatiquement le champ EPR.

Sorties dans le dossier outputs :
- Delta_NDVI_2015_2025.tif
- Transects_Vulnerabilite.geojson
- Points_Echantillonnage_NDVI.geojson
- Vulnerabilite_Cotiere_Transects.csv

Dépendances : geopandas, rasterio, numpy, pandas, shapely.
"""

from pathlib import Path
import warnings
import numpy as np
import pandas as pd
import geopandas as gpd
import rasterio
from rasterio.warp import reproject, Resampling
from rasterio.transform import xy

# ============================================================
# 1. CONFIGURATION : MODIFIER UNIQUEMENT CES CHEMINS SI BESOIN
# ============================================================

DOSSIER = Path(".")
NDVI_2015 = DOSSIER / "data" / "NDVI_Langue_Barbarie_2015.tif"
NDVI_2025 = DOSSIER / "data" / "NDVI_Langue_Barbarie_2025.tif"
TRANSECTS = DOSSIER / "data" / "Transects_EPR_LRR.geojson"
DOSSIER_SORTIE = DOSSIER / "outputs"

# Champ EPR en m/an. Laisser None pour détection automatique.
CHAMP_EPR = None

# Espacement entre les points échantillonnés sur chaque transect (m).
PAS_ECHANTILLONNAGE_M = 10

# Pondérations de l'indice final (somme = 1).
POIDS_EROSION = 0.60
POIDS_VEGETATION = 0.40

# Seuils de classification EPR (m/an).
# EPR négatif = recul/érosion ; positif = avancée/accrétion.
SEUIL_EROSION_FORTE = -1.0
SEUIL_EROSION_MODEREE = -0.2

# Seuils de classification du delta NDVI.
# Delta < -0.15 : forte perte de végétation ; -0.15 à -0.05 : perte modérée.
SEUIL_PERTE_FORTE = -0.15
SEUIL_PERTE_MODEREE = -0.05

# ============================================================
# 2. FONCTIONS
# ============================================================

def verifier_fichier(path):
    if not path.exists():
        raise FileNotFoundError(
            f"Fichier introuvable : {path}\n"
            "Vérifiez le nom et placez le fichier dans le dossier indiqué "
            "ou modifiez son chemin dans CONFIGURATION."
        )

def normaliser_ndvi(array):
    """Convertit les NDVI entiers mis à l'échelle en valeurs -1 à +1."""
    arr = array.astype("float32")
    valides = arr[np.isfinite(arr)]
    if valides.size and np.nanmax(valides) > 2:
        arr = arr / 10000.0
    arr[(arr < -1.1) | (arr > 1.1)] = np.nan
    return arr

def trouver_champ_epr(gdf):
    if CHAMP_EPR:
        if CHAMP_EPR not in gdf.columns:
            raise ValueError(f"Le champ {CHAMP_EPR!r} est absent. Champs : {list(gdf.columns)}")
        return CHAMP_EPR

    candidats = [
        "EPR", "epr", "EPR_m_an", "EPR_rate", "epr_rate",
        "rate_EPR", "rate", "rate_time", "slope", "LRR"
    ]
    for nom in candidats:
        if nom in gdf.columns:
            return nom

    possibles = [
        c for c in gdf.columns
        if c != gdf.geometry.name and any(k in c.lower() for k in ("epr", "rate", "taux"))
    ]
    if possibles:
        print("Champ de taux détecté :", possibles[0])
        return possibles[0]

    raise ValueError(
        "Aucun champ EPR détecté dans les transects. "
        f"Champs disponibles : {list(gdf.columns)}. "
        "Renseignez CHAMP_EPR dans CONFIG."
    )

def classer_erosion(epr):
    if pd.isna(epr):
        return np.nan
    if epr < SEUIL_EROSION_FORTE:
        return 3
    if epr < SEUIL_EROSION_MODEREE:
        return 2
    if epr <= 0.2:
        return 1
    return 0

def classer_vegetation(delta):
    if pd.isna(delta):
        return np.nan
    if delta <= SEUIL_PERTE_FORTE:
        return 3
    if delta <= SEUIL_PERTE_MODEREE:
        return 2
    if delta < 0:
        return 1
    return 0

def nom_classe(score):
    if pd.isna(score):
        return "Non déterminée"
    if score < 0.75:
        return "Faible"
    if score < 1.50:
        return "Modérée"
    if score < 2.25:
        return "Élevée"
    return "Très élevée"

# ============================================================
# 3. VÉRIFICATION DES DONNÉES
# ============================================================

for fichier in (NDVI_2015, NDVI_2025, TRANSECTS):
    verifier_fichier(fichier)

DOSSIER_SORTIE.mkdir(parents=True, exist_ok=True)

# ============================================================
# 4. CALCUL DU DELTA NDVI SUR UNE GRILLE COMMUNE
# ============================================================

with rasterio.open(NDVI_2015) as src15, rasterio.open(NDVI_2025) as src25:
    profil = src25.profile.copy()
    profil.update(dtype="float32", count=1, nodata=-9999.0, compress="deflate")

    ndvi25 = normaliser_ndvi(src25.read(1))
    ndvi15_aligne = np.full((src25.height, src25.width), np.nan, dtype="float32")

    source15 = normaliser_ndvi(src15.read(1))
    reproject(
        source=source15,
        destination=ndvi15_aligne,
        src_transform=src15.transform,
        src_crs=src15.crs,
        dst_transform=src25.transform,
        dst_crs=src25.crs,
        resampling=Resampling.bilinear,
        src_nodata=np.nan,
        dst_nodata=np.nan
    )

    delta = ndvi25 - ndvi15_aligne
    delta[~np.isfinite(delta)] = -9999.0

    chemin_delta = DOSSIER_SORTIE / "Delta_NDVI_2015_2025.tif"
    with rasterio.open(chemin_delta, "w", **profil) as dst:
        dst.write(delta.astype("float32"), 1)

    raster_crs = src25.crs
    transform = src25.transform
    hauteur, largeur = src25.height, src25.width

print("Delta NDVI calculé :", chemin_delta)

# ============================================================
# 5. CHARGEMENT ET REPROJECTION DES TRANSECTS
# ============================================================

gdf = gpd.read_file(TRANSECTS)
if gdf.empty:
    raise ValueError("La couche de transects est vide.")
if gdf.crs is None:
    raise ValueError("La couche de transects n'a pas de SCR/CRS défini.")

champ_epr = trouver_champ_epr(gdf)
gdf["EPR_utilise_m_an"] = pd.to_numeric(gdf[champ_epr], errors="coerce")

# Calculs de distances en mètres : UTM 28N pour la zone de Saint-Louis.
gdf_m = gdf.to_crs("EPSG:32628")
gdf_raster = gdf_m.to_crs(raster_crs)

# ============================================================
# 6. ÉCHANTILLONNAGE DU DELTA NDVI LE LONG DE CHAQUE TRANSECT
# ============================================================

points_sortie = []
moyennes_delta = []

with rasterio.open(chemin_delta) as src:
    for idx, geom in enumerate(gdf_raster.geometry):
        if geom is None or geom.is_empty:
            moyennes_delta.append(np.nan)
            continue

        longueur = geom.length
        n = max(2, int(np.ceil(longueur / PAS_ECHANTILLONNAGE_M)) + 1)
        distances = np.linspace(0, longueur, n)
        valeurs = []

        for distance in distances:
            pt = geom.interpolate(float(distance))
            try:
                valeur = next(src.sample([(pt.x, pt.y)]))[0]
            except Exception:
                valeur = -9999

            if np.isfinite(valeur) and valeur != -9999:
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
# 7. INDICE DE VULNÉRABILITÉ CÔTIÈRE
# ============================================================

gdf_m["Score_erosion"] = gdf_m["EPR_utilise_m_an"].apply(classer_erosion)
gdf_m["Score_perte_vegetation"] = gdf_m["Delta_NDVI_moyen"].apply(classer_vegetation)

gdf_m["Indice_vulnerabilite"] = (
    POIDS_EROSION * gdf_m["Score_erosion"]
    + POIDS_VEGETATION * gdf_m["Score_perte_vegetation"]
)

gdf_m["Classe_vulnerabilite"] = gdf_m["Indice_vulnerabilite"].apply(nom_classe)

# Libellé simplifié du changement de végétation.
gdf_m["Evolution_vegetation"] = np.select(
    [
        gdf_m["Delta_NDVI_moyen"] <= SEUIL_PERTE_FORTE,
        gdf_m["Delta_NDVI_moyen"].between(SEUIL_PERTE_FORTE, SEUIL_PERTE_MODEREE, inclusive="right"),
        gdf_m["Delta_NDVI_moyen"] < 0,
        gdf_m["Delta_NDVI_moyen"] >= 0
    ],
    [
        "Forte diminution",
        "Diminution modérée",
        "Légère diminution",
        "Stable ou augmentation"
    ],
    default="Non déterminée"
)

# Export en GeoJSON dans le SCR géographique pour QGIS/web.
sortie_transects = DOSSIER_SORTIE / "Transects_Vulnerabilite.geojson"
gdf_m.to_crs("EPSG:4326").to_file(sortie_transects, driver="GeoJSON")

# Export des points d'échantillonnage.
if points_sortie:
    pts = gpd.GeoDataFrame(points_sortie, geometry="geometry", crs=raster_crs)
    pts.to_crs("EPSG:4326").to_file(
        DOSSIER_SORTIE / "Points_Echantillonnage_NDVI.geojson",
        driver="GeoJSON"
    )

# Tableau CSV (sans géométrie).
table = pd.DataFrame(gdf_m.drop(columns="geometry"))
table.to_csv(
    DOSSIER_SORTIE / "Vulnerabilite_Cotiere_Transects.csv",
    index=False,
    encoding="utf-8-sig"
)

# ============================================================
# 8. BILAN
# ============================================================

print("\n========== TRAITEMENT TERMINÉ ==========")
print("Transects traités :", len(gdf_m))
print("Champ EPR utilisé :", champ_epr)
print("Transects sans valeur NDVI :", int(gdf_m["Delta_NDVI_moyen"].isna().sum()))
print("\nRépartition des classes :")
print(gdf_m["Classe_vulnerabilite"].value_counts(dropna=False))
print("\nFichiers produits dans :", DOSSIER_SORTIE.resolve())
print("- Delta_NDVI_2015_2025.tif")
print("- Transects_Vulnerabilite.geojson")
print("- Points_Echantillonnage_NDVI.geojson")
print("- Vulnerabilite_Cotiere_Transects.csv")
print("\nIMPORTANT : les pondérations et seuils sont des choix méthodologiques")
print("à justifier et à valider dans le rapport. L'indice est un indicateur")
print("relatif basé ici sur l'érosion EPR et l'évolution du couvert végétal ;")
print("il ne remplace pas une analyse de submersion marine ni une validation terrain.")
