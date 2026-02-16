import requests
import os
import base64

# Configuration
API_KEY = "pat_BC6vQTNdGMFzw1qfAeXmEWJzpnGWIN6J"
URL = "https://api.va.landing.ai/v1/ade/parse"
MODEL = "dpt-2-latest"

def configure_headers(api_key):
    print(f"Key being used: {api_key}")
    auth_str = f"{api_key}:"
    b64_auth_str = base64.b64encode(auth_str.encode()).decode()
    return {"Authorization": f"Basic {b64_auth_str}"}

# Create a dummy PDF file for testing
with open("test.pdf", "wb") as f:
    f.write(b"%PDF-1.4\n%EOF")

headers = configure_headers(API_KEY)
files = {"document": ("test.pdf", open("test.pdf", "rb"), "application/pdf")}
data = {"model": MODEL}

print(f"Testing connection to {URL}...")
print(f"Headers: {headers}")

try:
    response = requests.post(URL, headers=headers, files=files, data=data, timeout=30)
    print(f"\nStatus Code: {response.status_code}")
    print(f"Response Body: {response.text}")
except Exception as e:
    print(f"\nException: {str(e)}")
finally:
    if os.path.exists("test.pdf"):
        os.remove("test.pdf")
