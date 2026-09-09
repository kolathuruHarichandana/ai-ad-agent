from dotenv import load_dotenv
import os
load_dotenv()
print("Key loaded:", bool(os.getenv("GOOGLE_API_KEY")))