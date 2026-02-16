import os
from pathlib import Path
from dotenv import load_dotenv

print(f"Current working directory: {os.getcwd()}")
print(f"__file__: {__file__}")

# Simulate main.py logic
env_path_parent = Path(__file__).parent.parent / '.env'
print(f"Parent .env path: {env_path_parent.resolve()}")
print(f"Parent .env exists: {env_path_parent.exists()}")

env_path_local = Path(__file__).parent / '.env'
print(f"Local .env path: {env_path_local.resolve()}")
print(f"Local .env exists: {env_path_local.exists()}")

# Try loading parent
load_dotenv(dotenv_path=env_path_parent)
print(f"LLM_PROVIDER after parent load: {os.getenv('LLM_PROVIDER')}")
print(f"LANDING_API_KEY after parent load: {os.getenv('LANDING_API_KEY')}")

# Try loading local (override)
load_dotenv(dotenv_path=env_path_local, override=True)
print(f"LANDING_API_KEY after local load: {os.getenv('LANDING_API_KEY')}")
