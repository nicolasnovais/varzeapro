# Gera 192 e apple-touch (180) a partir do PNG de 512. Uso: python dev/icons/resize.py
from PIL import Image

src = Image.open('assets/img/icons/icon-512.png').convert('RGB')
src.resize((192, 192), Image.LANCZOS).save('assets/img/icons/icon-192.png', optimize=True)
src.resize((180, 180), Image.LANCZOS).save('assets/img/icons/apple-touch-icon.png', optimize=True)
print('ok')
