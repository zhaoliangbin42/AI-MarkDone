#!/usr/bin/env python3
"""Prepare the PNG golden's local CJK typeface from Apple's document font."""

import argparse
import hashlib
import json
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont


ROOT = Path(__file__).resolve().parent.parent
SOURCE_SHA256 = '9ff3ce9439fe285cdabb46f9ceb46b1ac58f1ca07e6f4a764e8286db621a0af9'
FACE = 'PingFangSC-Regular'
VERSION = '21.0d1e1'


def cjk_fixture_characters():
    corpus = json.loads((ROOT / 'tests/fixtures/image-export/message-export-corpus.json').read_text(encoding='utf-8'))
    text = json.dumps(corpus, ensure_ascii=False)
    return {
        ord(char) for char in text
        if '\u3000' <= char <= '\u303f' or '\u3400' <= char <= '\u9fff' or '\uff00' <= char <= '\uffef'
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, help="The local PingFang.ttc document collection from Apple's font catalog")
    parser.add_argument('--output', type=Path, default=ROOT / 'output/image-export/reference-cjk.otf')
    args = parser.parse_args()
    if hashlib.sha256(args.source.read_bytes()).hexdigest() != SOURCE_SHA256:
        parser.error(f'expected the {FACE} {VERSION} document collection, not the macOS UI font')

    options = subset.Options()
    options.passthrough_tables = True
    options.recalc_timestamp = False
    options.name_IDs = ['*']
    with TTFont(args.source, fontNumber=3, recalcTimestamp=False) as font:
        if font['name'].getDebugName(6) != FACE or font['name'].getDebugName(5) != VERSION:
            parser.error('the document collection does not contain the expected reference face')
        selected = cjk_fixture_characters()
        if not selected <= font.getBestCmap().keys():
            parser.error('the document face does not cover the PNG fixture')
        subsetter = subset.Subsetter(options=options)
        subsetter.populate(unicodes=selected)
        subsetter.subset(font)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        font.save(args.output)

    digest = hashlib.sha256(args.output.read_bytes()).hexdigest()
    metadata = {'face': FACE, 'version': VERSION, 'sha256': digest}
    manifest = args.output.with_name(f'{args.output.name}.json')
    manifest.write_text(json.dumps(metadata, indent=2) + '\n', encoding='utf-8')
    print(args.output)


if __name__ == '__main__':
    main()
