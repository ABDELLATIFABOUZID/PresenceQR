from pathlib import Path
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import simpleSplit
from reportlab.lib.colors import HexColor
from pypdf import PdfReader
for doc in ['Justification','Exploitation']:
    c=Canvas(doc+'.pdf',pagesize=(595,842))
    c.setTitle('PrésenceQR | '+doc)
    pages=Path(doc+'.md').read_text(encoding='utf-8-sig').strip().split('# ')[1:]
    for i,page in enumerate(pages,1):
        title,*lines=page.strip().splitlines()
        c.setFillColor(HexColor('#007c70'))
        c.setFont('Helvetica-Bold',11)
        c.drawString(45,789,'PRÉSENCE QR     /     ENSA SAFI')
        c.drawRightString(550,789,doc.upper())
        c.setFillColor(HexColor('#102f49'))
        c.setFont('Helvetica-Bold',24)
        c.drawString(45,742,title)
        size=11
        while True:
            y=706
            content=[]
            for line in lines:
                font='Courier' if line.startswith('>') else 'Helvetica'
                fs=size*.84 if font=='Courier' else size
                if not line:y-=8
                for part in simpleSplit(line.removeprefix('> '),font,fs,505):
                    content.append((font,fs,y,part))
                    y-=fs*1.34
            if y>55:break
            size-=.25
        for font,fs,y,part in content:
            c.setFont(font,fs)
            c.drawString(45,y,part)
        print(title,size,y)
        c.setStrokeColor(HexColor('#bcd8d5'))
        c.line(45,48,550,48)
        c.setFont('Helvetica',9)
        c.drawString(45,30,'PrésenceQR    /    Validation locale')
        c.drawRightString(550,30,f'{i}    /    {len(pages)}')
        c.showPage()
    c.save()
    assert len(PdfReader(doc+'.pdf').pages)==len(pages)
