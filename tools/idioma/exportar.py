# nombre.pt y texto.pt → pesos en 8 bits dentro del propio archivo. python3 exportar.py op|pk nombre.pt texto.pt, o python3 exportar.py es espanol.pt
import sys, json, struct, base64, os, numpy as np, torch
G, *F = sys.argv[1:]; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from entrenar import Net
if G == 'es': sys.argv[1:] = []; from espanol import Net
def pack(f):
    n = Net(); n.load_state_dict(torch.load(f)); n.eval(); H, B = [], b''
    for c, b in zip(n.c, n.b):
        g = b.weight / torch.sqrt(b.running_var + b.eps); w = (c.weight * g[:, None, None, None]).detach().numpy(); t = (b.bias + (c.bias - b.running_mean) * g).detach().numpy(); w = w.reshape(len(w), -1); s = np.abs(w).max(1) / 127
        B += np.round(w / s[:, None]).astype(np.int8).tobytes(); H.append(dict(k=c.kernel_size[0], st=c.stride[0], p=c.padding[0], o=len(w), n=w.shape[1], s=[float('%.5g' % v) for v in s], b=[float('%.5g' % v) for v in t]))
    w = n.f.weight.detach().numpy(); s = np.abs(w).max() / 127; B += np.round(w / s).astype(np.int8).tobytes(); H.append(dict(o=1, n=w.size, s=[float('%.5g' % s)], b=[float('%.5g' % n.f.bias.item())]))
    h = json.dumps(H, separators=(',', ':')).encode(); h += b' ' * (-(4 + len(h)) % 4); return base64.b64encode(struct.pack('<I', len(h)) + h + B).decode()
D = os.path.dirname(os.path.abspath(__file__)) + '/../../docs/'
Z = {'op': ('vitrina/js/idioma.js', '../../js/red.js', '// ¿La carta de One Piece está en japonés? Dos redes pequeñas (entrenadas con las dos ediciones de 1.500 cartas: tools/idioma/entrenar.py) miran la franja del nombre y el texto del efecto, sin leerlos. Todo en el móvil.', ((240, 44, .06, .94, .80, .96), (172, 100, .07, .50, .61, .79))),
     'pk': ('js/pokeja.js', './red.js', '// ¿La carta de Pokémon está en japonés? Dos redes pequeñas (entrenadas con 6.000 cartas de todas las épocas: tools/idioma/pokemon.py) miran la franja del nombre y la zona del texto, sin leerlas. Todo en el móvil.', ((240, 52, .06, .94, .018, .16), (256, 160, .06, .94, .50, .90))),
     'es': ('js/pokees.js', './red.js', '// ¿La carta de Pokémon está en español o en inglés? Una red pequeña (entrenada con 1.500 cartas en los dos idiomas: tools/idioma/espanol.py) mira la zona del texto, sin leerlo. Positivo = español. Todo en el móvil.', ((400, 264, .06, .94, .50, .92),))}
out, red, say, zones = Z[G]; N = ', '.join("{ W: %d, H: %d, X0: %s, X1: %s, Y0: %s, Y1: %s, b: '%s' }" % (*map(lambda v: ('%.3f' % v).strip('0') if v < 1 else v, z), pack(f)) for z, f in zip(zones, F))
open(D + out, 'w').write(f"{say}\nimport {{ reader }} from '{red}';\nexport const {'spanish' if G == 'es' else 'japanese'} = reader([{N}]);\n"); print(out)
