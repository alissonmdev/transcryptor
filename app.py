import os
import uuid
import boto3
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from botocore.exceptions import NoCredentialsError, PartialCredentialsError, ClientError
from dotenv import load_dotenv

# Carrega variáveis de ambiente
load_dotenv()

app = FastAPI(title="AWS Textract Transcriber API")

# Certifica-se de que a pasta static existe
os.makedirs("static", exist_ok=True)

# Monta arquivos estáticos
app.mount("/static", StaticFiles(directory="static"), name="static")

@app.get("/", response_class=HTMLResponse)
async def read_root():
    """Serves the main application page."""
    index_path = os.path.join("static", "index.html")
    if os.path.exists(index_path):
        with open(index_path, "r", encoding="utf-8") as f:
            return HTMLResponse(content=f.read())
    return HTMLResponse(content="<h1>Frontend under construction. Please refresh.</h1>")

def check_aws_credentials():
    """Checks if AWS credentials are configured either in environment variables or standard paths."""
    session = boto3.Session()
    credentials = session.get_credentials()
    return credentials is not None

@app.get("/api/status")
async def get_status():
    """Endpoint to check configuration status of the backend."""
    aws_configured = check_aws_credentials()
    return {
        "aws_configured": aws_configured,
        "region": os.getenv("AWS_DEFAULT_REGION", "us-east-1")
    }

@app.post("/api/transcribe")
async def transcribe_image(
    file: UploadFile = File(...),
    mode: str = Form("aws"),  # "aws" ou "mock"
    region: str = Form("us-east-1")
):
    """
    Recebe um upload de imagem e retorna o texto extraído e as caixas delimitadoras.
    Se mode for 'mock', retorna dados simulados realistas.
    """
    contents = await file.read()
    
    if mode == "mock":
        # Retorna dados simulados estruturados para fins de demonstração da UI
        return get_mock_response(file.filename)

    # Modo AWS real
    try:
        # Inicializa cliente do Textract com credenciais do ambiente
        # Se as credenciais estiverem no arquivo .env, o python-dotenv já as carregou nas env vars.
        textract = boto3.client('textract', region_name=region)
        
        response = textract.detect_document_text(Document={'Bytes': contents})
        
        # Filtra os blocos retornando apenas as linhas e suas coordenadas
        lines = []
        for block in response.get("Blocks", []):
            if block["BlockType"] == "LINE":
                lines.append({
                    "id": block["Id"],
                    "text": block["Text"],
                    "confidence": block["Confidence"],
                    "geometry": {
                        "left": block["Geometry"]["BoundingBox"]["Left"],
                        "top": block["Geometry"]["BoundingBox"]["Top"],
                        "width": block["Geometry"]["BoundingBox"]["Width"],
                        "height": block["Geometry"]["BoundingBox"]["Height"]
                    }
                })
        
        return {
            "success": True,
            "filename": file.filename,
            "mode": "aws",
            "lines": lines
        }
        
    except NoCredentialsError:
        return JSONResponse(
            status_code=400,
            content={
                "success": False,
                "error_type": "NoCredentialsError",
                "message": "Credenciais AWS não encontradas no servidor. Use o Modo Simulado no painel lateral ou configure o arquivo .env"
            }
        )
    except PartialCredentialsError:
        return JSONResponse(
            status_code=400,
            content={
                "success": False,
                "error_type": "PartialCredentialsError",
                "message": "Credenciais AWS incompletas ou incorretas. Por favor, revise as configurações."
            }
        )
    except ClientError as e:
        return JSONResponse(
            status_code=400,
            content={
                "success": False,
                "error_type": "ClientError",
                "message": f"Erro do cliente AWS: {e.response['Error']['Message']}"
            }
        )
    except Exception as e:
        return JSONResponse(
            status_code=500,
            content={
                "success": False,
                "error_type": "Exception",
                "message": f"Erro interno ao processar imagem: {str(e)}"
            }
        )

def get_mock_response(filename: str):
    """Retorna dados de transcrição simulados e caixas delimitadoras realistas."""
    return {
        "success": True,
        "filename": filename,
        "mode": "mock",
        "lines": [
            {
                "id": "line-1",
                "text": "AWS TEXTRACT DEMO",
                "confidence": 99.8,
                "geometry": {"left": 0.28, "top": 0.10, "width": 0.44, "height": 0.08}
            },
            {
                "id": "line-2",
                "text": "Fatura N°: #9823-A",
                "confidence": 98.5,
                "geometry": {"left": 0.10, "top": 0.25, "width": 0.32, "height": 0.04}
            },
            {
                "id": "line-3",
                "text": "Data Emissão: 24/07/2026",
                "confidence": 99.1,
                "geometry": {"left": 0.10, "top": 0.31, "width": 0.38, "height": 0.04}
            },
            {
                "id": "line-4",
                "text": "Descrição do Item",
                "confidence": 97.4,
                "geometry": {"left": 0.10, "top": 0.45, "width": 0.25, "height": 0.03}
            },
            {
                "id": "line-5",
                "text": "Valor Unitário",
                "confidence": 99.0,
                "geometry": {"left": 0.70, "top": 0.45, "width": 0.20, "height": 0.03}
            },
            {
                "id": "line-6",
                "text": "Assinatura do Bootcamp DIO",
                "confidence": 99.7,
                "geometry": {"left": 0.10, "top": 0.52, "width": 0.36, "height": 0.03}
            },
            {
                "id": "line-7",
                "text": "R$ 150,00",
                "confidence": 98.9,
                "geometry": {"left": 0.75, "top": 0.52, "width": 0.15, "height": 0.03}
            },
            {
                "id": "line-8",
                "text": "Taxa de Serviço Cloud",
                "confidence": 99.4,
                "geometry": {"left": 0.10, "top": 0.58, "width": 0.28, "height": 0.03}
            },
            {
                "id": "line-9",
                "text": "R$ 15,00",
                "confidence": 99.5,
                "geometry": {"left": 0.76, "top": 0.58, "width": 0.14, "height": 0.03}
            },
            {
                "id": "line-10",
                "text": "Total Geral:",
                "confidence": 99.9,
                "geometry": {"left": 0.10, "top": 0.72, "width": 0.22, "height": 0.05}
            },
            {
                "id": "line-11",
                "text": "R$ 165,00",
                "confidence": 99.9,
                "geometry": {"left": 0.72, "top": 0.72, "width": 0.18, "height": 0.05}
            },
            {
                "id": "line-12",
                "text": "Obrigado por usar nossos serviços!",
                "confidence": 98.0,
                "geometry": {"left": 0.25, "top": 0.88, "width": 0.50, "height": 0.04}
            }
        ]
    }
