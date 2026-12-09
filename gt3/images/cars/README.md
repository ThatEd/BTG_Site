# BTG GT3 car images

The seed builder auto-discovers images in per-car folders:

```
gt3/images/cars/<car-id>/
```

Every image file in a car folder becomes one unique marketplace listing for that
car. To update images, drop files into the matching car folder and rebuild:

```powershell
node scripts/build-gt3-seed.mjs
```

Current folders:

- `audi-r8-lms-gt3-evo-ii`
- `mercedes-amg-gt3-evo`
- `bmw-m4-gt3`
- `lexus-rc-f-gt3`
- `acura-nsx-gt3`
- `lamborghini-huracan-gt3-evo2`
- `mclaren-720s-gt3-evo`
- `porsche-911-gt3-r-992`
- `ford-mustang-gt3`
- `aston-martin-vantage-amr-gt3-evo`
- `ferrari-296-gt3`
- `chevrolet-corvette-z06-gt3r`
- `nissan-gt-r-gt3`
- `ferrari-488-gt3`
- `bentley-continental-gt3`

The Nissan GT-R GT3, Ferrari 488 GT3 and Bentley Continental GT3 were added with the full specification update.
