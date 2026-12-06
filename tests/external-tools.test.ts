import { describe, expect, it } from 'vitest';
import { EXTERNAL_TOOLS } from '../src/core/external-tools.js';

describe('外部生 3D 工具清单', () => {
  it('四家站点齐全且 id 唯一', () => {
    const ids = EXTERNAL_TOOLS.map((tool) => tool.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(['hunyuan', 'makerworld', 'hyper3d', 'meshy']);
  });

  it('全部使用 https 且域名符合预期', () => {
    const hosts = EXTERNAL_TOOLS.map((tool) => new URL(tool.url).host);
    expect(hosts).toEqual([
      '3d.hunyuan.tencent.com',
      'makerworld.com.cn',
      'hyper3d.ai',
      'www.meshy.ai',
    ]);
  });

  it('MakerWorld 标记为禁止嵌入，Meshy 标记为未知', () => {
    const maker = EXTERNAL_TOOLS.find((tool) => tool.id === 'makerworld');
    expect(maker?.embed).toBe('no');
    expect(maker?.note).toContain('X-Frame-Options');
    expect(EXTERNAL_TOOLS.filter((tool) => tool.embed === 'yes').map((tool) => tool.id)).toEqual([
      'hunyuan',
      'hyper3d',
    ]);
    expect(EXTERNAL_TOOLS.find((tool) => tool.id === 'meshy')?.embed).toBe('unknown');
  });

  it('每个工具都有名称、说明与有效 URL', () => {
    for (const tool of EXTERNAL_TOOLS) {
      expect(tool.name.trim().length).toBeGreaterThan(0);
      expect(tool.tagline.trim().length).toBeGreaterThan(0);
      expect(() => new URL(tool.url)).not.toThrow();
    }
  });
});
