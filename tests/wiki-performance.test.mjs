import test from 'node:test';
import {checkWikiPerformance} from '../tools/check-wiki-performance.mjs';
test('Wiki startup keeps optional engine imports and OOUI outside the critical graph',checkWikiPerformance);
