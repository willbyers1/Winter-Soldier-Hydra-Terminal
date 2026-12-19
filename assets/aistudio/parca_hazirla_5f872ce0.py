import os
import matplotlib.pyplot as plt
from mpl_toolkits.mplot3d.art3d import Poly3DCollection
from stl import mesh

# Klasördeki her bir STL dosyası için ayrı işlem yap
for dosya in os.listdir('.'):
    if dosya.endswith('.stl'):
        parca_adi = dosya.replace('.stl', '')
        print(f"İşleniyor: {dosya}...")
        
        model = mesh.Mesh.from_file(dosya)
        hacim, agirlik_merkezi, _ = model.get_mass_properties()
        boyutlar = model.max_ - model.min_
        
        # 1. ADIM: Parça için detaylı teknik bilgi (.txt) oluştur
        txt_adi = f"{parca_adi}_detay.txt"
        with open(txt_adi, "w", encoding="utf-8") as f:
            f.write(f"PARÇA ADI: {parca_adi}\n")
            f.write(f"Yüzey (Üçgen) Sayısı: {len(model.vectors)}\n")
            f.write(f"Genişlik (X): {boyutlar[0]:.2f} mm\n")
            f.write(f"Derinlik (Y): {boyutlar[1]:.2f} mm\n")
            f.write(f"Yükseklik (Z): {boyutlar[2]:.2f} mm\n")
            f.write(f"Hacim: {hacim:.2f} mm³\n")
            f.write(f"Minimum Koordinatlar (X,Y,Z): {model.min_}\n")
            f.write(f"Maksimum Koordinatlar (X,Y,Z): {model.max_}\n")
            f.write(f"Ağırlık Merkezi (X,Y,Z): {agirlik_merkezi}\n")

        # 2. ADIM: Parçanın 4 farklı açıdan 3B görselini (.png) oluştur
        fig = plt.figure(figsize=(12, 10))
        acilar = [(30, 45, "Izometrik"), (0, 0, "On Gorunum"), (0, 90, "Yan Gorunum"), (90, 0, "Ust Gorunum")]
        
        # Çizim hızı için çok yoğun modellerde yüzeyleri örnekle
        adim = max(1, len(model.vectors) // 15000)
        ornek_vektorler = model.vectors[::adim]

        for i, (elev, azim, baslik) in enumerate(acilar, 1):
            ax = fig.add_subplot(2, 2, i, projection='3d')
            koleksiyon = Poly3DCollection(ornek_vektorler, alpha=0.85, facecolor='#4a90e2', edgecolor='#1c3d5a', linewidth=0.1)
            ax.add_collection3d(koleksiyon)
            
            # Eksenleri model boyutuna göre orantıla
            olcek = model.points.flatten()
            ax.auto_scale_xyz(olcek, olcek, olcek)
            ax.view_init(elev=elev, azim=azim)
            ax.set_title(f"{parca_adi} - {baslik}")
            ax.set_xlabel("X (mm)")
            ax.set_ylabel("Y (mm)")
            ax.set_zlabel("Z (mm)")

        plt.tight_layout()
        png_adi = f"{parca_adi}_gorunum.png"
        plt.savefig(png_adi, dpi=200)
        plt.close(fig)
        print(f"Hazır: {txt_adi} ve {png_adi}")

print("\nTüm parçalar Google AI Studio için ayrı ayrı hazırlandı!")
