import io
import json
import os

import numpy as np
import tensorflow as tf

from PIL import Image, ImageOps, UnidentifiedImageError
from fastapi import FastAPI, File, HTTPException, UploadFile
from contextlib import asynccontextmanager

# ==========================================
# CONFIGURACION
# ==========================================

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

MODEL_PATH = os.path.join(
    BASE_DIR, "models", "derma_sim_cnn_v3_final.keras"
)

CONFIG_PATH = os.path.join(
    BASE_DIR, "models", "configuracion_modelo.json"
)

MAX_FILE_SIZE = 10 * 1024 * 1024

modelo = None
configuracion = None


# ==========================================
# CARGA DEL MODELO
# ==========================================

@asynccontextmanager
async def lifespan(app: FastAPI):
    global modelo, configuracion

    if not os.path.exists(MODEL_PATH):
        raise RuntimeError("No se encuentra el modelo CNN")

    if not os.path.exists(CONFIG_PATH):
        raise RuntimeError("No se encuentra la configuracion")

    print("Cargando modelo DERMA-SIM CNN V3...")

    modelo = tf.keras.models.load_model(
        MODEL_PATH,
        compile=False
    )

    with open(CONFIG_PATH, "r", encoding="utf-8") as archivo:
        configuracion = json.load(archivo)

    print("Modelo DERMA-SIM cargado correctamente")
    print("Arquitectura:", configuracion["arquitectura"])
    print("Clases:", configuracion["clases"])

    yield

    modelo = None
    print("Servicio DERMA-SIM detenido")


# ==========================================
# APLICACION FASTAPI
# ==========================================

app = FastAPI(
    title="DERMA-SIM AI Service",
    description="Servicio de clasificacion educativa de imagenes dermatologicas",
    version="1.0.0",
    lifespan=lifespan
)


# ==========================================
# ENDPOINT DE ESTADO
# ==========================================

@app.get("/health")
async def health():

    return {
        "servicio": "DERMA-SIM AI",
        "estado": "activo" if modelo is not None else "no disponible",
        "modelo_cargado": modelo is not None,
        "arquitectura": "MobileNetV2"
    }


# ==========================================
# PREPROCESAMIENTO DE IMAGEN
# ==========================================

def procesar_imagen(contenido):

    try:
        imagen = Image.open(io.BytesIO(contenido))

        imagen = ImageOps.exif_transpose(imagen)
        imagen = imagen.convert("RGB")

        imagen = imagen.resize(
            (224, 224),
            Image.Resampling.BILINEAR
        )

        arreglo = np.asarray(
            imagen,
            dtype=np.float32
        )

        # El modelo incorpora una capa Rescaling:
        # scale=2.0 y offset=-1.0.
        # Por eso aqui normalizamos solamente a [0, 1].

        arreglo = arreglo / 255.0

        arreglo = np.expand_dims(arreglo, axis=0)

        return arreglo

    except (UnidentifiedImageError, OSError, ValueError):
        raise HTTPException(
            status_code=400,
            detail="El archivo no contiene una imagen valida"
        )


# ==========================================
# ENDPOINT DE PREDICCION
# ==========================================

@app.post("/predict")
async def predecir(
    archivo: UploadFile = File(...)
):

    if modelo is None or configuracion is None:
        raise HTTPException(
            status_code=503,
            detail="El modelo no esta disponible"
        )

    contenido = await archivo.read(MAX_FILE_SIZE + 1)

    if not contenido:
        raise HTTPException(
            status_code=400,
            detail="No se envio ninguna imagen"
        )

    if len(contenido) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="La imagen supera el limite de 10 MB"
        )

    imagen = procesar_imagen(contenido)

    try:
        resultado = modelo.predict(
            imagen,
            verbose=0
        )

        probabilidades = resultado[0]

        if (
            len(probabilidades) != configuracion["numero_clases"]
            or not np.all(np.isfinite(probabilidades))
            or np.any(probabilidades < 0)
            or not np.isclose(np.sum(probabilidades), 1.0, atol=0.01)
        ):
            raise ValueError("Salida del modelo no valida")

        clases = configuracion["clases"]

        indice = int(np.argmax(probabilidades))

        predicciones = {
            clase: round(float(probabilidad) * 100, 2)
            for clase, probabilidad in zip(
                clases,
                probabilidades
            )
        }

        return {
            "exito": True,
            "modelo": configuracion["modelo"],
            "arquitectura": configuracion["arquitectura"],
            "prediccion": clases[indice],
            "confianza": round(
                float(probabilidades[indice]) * 100, 2
            ),
            "probabilidades": predicciones,
            "numero_clases": len(clases),
            "uso": "Apoyo educativo, no diagnostico medico"
        }

    except HTTPException:
        raise

    except Exception as error:
        print("Error durante la prediccion:", str(error))

        raise HTTPException(
            status_code=500,
            detail="No fue posible procesar la imagen"
        )


# ==========================================
# INFORMACION DEL SERVICIO
# ==========================================

@app.get("/")
async def inicio():

    return {
        "nombre": "DERMA-SIM",
        "servicio": "Inteligencia Artificial",
        "version": "1.0.0",
        "estado": "disponible",
        "documentacion": "/docs",
        "endpoints": [
            "/health",
            "/predict"
        ]
    }
