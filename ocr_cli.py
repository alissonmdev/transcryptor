#!/usr/bin/env python3
import os
import sys
import argparse
import boto3
from botocore.exceptions import NoCredentialsError, PartialCredentialsError, ClientError
from dotenv import load_dotenv

# Carrega variáveis do arquivo .env, se existir
load_dotenv()

def extract_text(image_path, region_name='us-east-1'):
    """
    Lê a imagem local, envia para o Amazon Textract e exibe o texto extraído.
    """
    if not os.path.exists(image_path):
        print(f"Erro: O arquivo '{image_path}' não foi encontrado.")
        sys.exit(1)

    print(f"Lendo imagem: {image_path}...")
    try:
        with open(image_path, 'rb') as document:
            image_bytes = document.read()
    except Exception as e:
        print(f"Erro ao ler o arquivo: {e}")
        sys.exit(1)

    print("Conectando ao Amazon Textract...")
    try:
        # O boto3 automaticamente procura pelas credenciais no arquivo ~/.aws/credentials
        # ou nas variáveis de ambiente AWS_ACCESS_KEY_ID e AWS_SECRET_ACCESS_KEY
        textract = boto3.client('textract', region_name=region_name)
        
        print("Enviando documento para análise...")
        response = textract.detect_document_text(Document={'Bytes': image_bytes})
        
        print("\n=== Texto Extraído ===")
        has_text = False
        for item in response.get("Blocks", []):
            if item["BlockType"] == "LINE":
                print(item["Text"])
                has_text = True
        
        if not has_text:
            print("[Nenhum texto detectado na imagem]")
        print("======================\n")

    except NoCredentialsError:
        print("\n[ERRO DE CREDENCIAIS]")
        print("Credenciais da AWS não encontradas.")
        print("Por favor, configure suas credenciais executando 'aws configure' ou criando um arquivo .env")
        print("com AWS_ACCESS_KEY_ID e AWS_SECRET_ACCESS_KEY configurados.")
    except PartialCredentialsError:
        print("\n[ERRO DE CREDENCIAIS]")
        print("Credenciais da AWS incompletas. Verifique suas chaves de acesso.")
    except ClientError as e:
        print(f"\n[ERRO DA API AWS] {e.response['Error']['Message']}")
    except Exception as e:
        print(f"\nErro inesperado: {e}")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Extrai texto de uma imagem usando Amazon Textract.")
    parser.add_argument("image_path", help="Caminho para o arquivo de imagem (PNG, JPEG).")
    parser.add_argument("--region", default="us-east-1", help="Região da AWS (padrão: us-east-1).")
    
    args = parser.parse_args()
    
    extract_text(args.image_path, region_name=args.region)
