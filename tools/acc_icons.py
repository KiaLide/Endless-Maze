"""把 50 件飾品各自的圖示加進圖集（web/assets/atlas.png、web/atlas.js、web/data.js 的 atlas 座標）。

圖塊來自 Dungeon Crawl Stone Soup 的開源圖塊（CC0），順序與 accessories.json 相同。
用法：python3 tools/acc_icons.py <DCSS rltiles 資料夾>
build_web.py 重建整份圖集時也會用同一份 ACC_TILE。
"""
import json, os, re, sys, base64
from PIL import Image

ACC_TILE = [
    # 劍士：連斬、反擊、破軍、堅毅、劍聖
    'item/talisman/blade', 'item/misc/misc_stone', 'item/amulet/jasper', 'item/amulet/bronze', 'item/amulet/zirconium',
    # 騎士：壁壘、衝鋒、守護、制裁、不屈
    'item/talisman/fortress', 'item/misc/misc_horn', 'item/amulet/artefact/urand_brooch_of_shielding', 'item/amulet/sapphire', 'item/amulet/brass',
    # 盜賊：暗殺、先制、毒刃、閃影、神偷
    'item/amulet/lapis_lazuli', 'item/armour/scarf1', 'item/talisman/snake', 'item/ring/artefact/urand_shadows', 'item/misc/misc_sack',
    # 法師：火焰、冰霜、雷霆、循環、魔盾
    'item/amulet/garnet', 'item/talisman/rimehorn', 'item/ring/artefact/urand_mage', 'item/misc/misc_zigfig', 'item/amulet/artefact/urand_amulet_invisibility',
    # 狂戰士：背水、吸血、重擊、不死、旋風
    'item/amulet/artefact/urand_bloodlust', 'item/talisman/vampire', 'item/misc/misc_tambourine_inert', 'item/talisman/death', 'item/armour/scarf2_2',
    # 聖女：溢愈、神聖、祝福、審判、聖盾
    'item/amulet/pearl', 'item/amulet/golden', 'item/amulet/artefact/urand_air', 'item/amulet/copper', 'item/amulet/diamond',
    # 劍姬：疾風、見切、薔薇、舞姬、居合
    'item/amulet/artefact/urand_hermit_pendant', 'item/amulet/platinum', 'item/amulet/cabochon', 'item/armour/april_boots1', 'item/ring/artefact/urand_octoring',
    # 魔女：吸取、詛咒、召喚、劇毒、黑貓
    'item/amulet/amethyst', 'item/talisman/statue', 'item/misc/misc_quad', 'item/talisman/spider', 'item/talisman/sphinx',
    # 遊俠：狙擊、毒箭、箭雨、遊擊、尋寶
    'item/talisman/vision', 'item/talisman/spore', 'item/misc/misc_vane', 'item/amulet/steel', 'item/talisman/lupine',
    # 武鬥家：連擊、氣功、昇龍、柔拳、鐵身
    'item/ring/wooden', 'item/amulet/jade', 'item/talisman/dragon', 'item/talisman/water', 'item/ring/artefact/urand_tortoise',
]
assert len(ACC_TILE) == 50 and len(set(ACC_TILE)) == 50

def main():
    rl = sys.argv[1]
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web')
    atlas = Image.open(os.path.join(root, 'assets/atlas.png')).convert('RGBA')
    dpath = os.path.join(root, 'data.js')
    src = open(dpath, encoding='utf-8').read()
    head, body = src.split('const DATA = ', 1)
    data = json.loads(body.rstrip().rstrip(';'))
    pos = data['atlas']
    for k in [k for k in pos if k.startswith('misc:acc')]: del pos[k]
    W = atlas.width
    y0 = max(v[1] + v[3] for v in pos.values()) + 1
    per = W // 33
    H = y0 + ((50 + per - 1) // per) * 33
    out = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    out.paste(atlas.crop((0, 0, W, min(atlas.height, y0))), (0, 0))
    for i, t in enumerate(ACC_TILE):
        im = Image.open(os.path.join(rl, t + '.png')).convert('RGBA')
        x, y = (i % per) * 33, y0 + (i // per) * 33
        out.paste(im, (x, y)); pos['misc:acc%d' % i] = [x, y, im.width, im.height]
    out.save(os.path.join(root, 'assets/atlas.png'), optimize=True)
    with open(dpath, 'w', encoding='utf-8') as f:
        f.write(head + 'const DATA = '); json.dump(data, f, ensure_ascii=False, separators=(',', ':')); f.write(';\n')
    b64 = base64.b64encode(open(os.path.join(root, 'assets/atlas.png'), 'rb').read()).decode()
    with open(os.path.join(root, 'atlas.js'), 'w', encoding='utf-8') as f:
        f.write('// 由 tools/build_web.py 產生，請勿手動修改\nconst ATLAS_SRC = "data:image/png;base64,' + b64 + '";\n')
    print('atlas', W, H)

if __name__ == '__main__':
    main()
