import { describe, expect, it } from 'vitest';
import { readScadFile, scadBaseName } from '../src/storage/projects.js';

describe('readScadFile', () => {
  it('读取 .scad 文件文本', async () => {
    const file = { text: async () => 'cube(10);\n' } as unknown as File;
    await expect(readScadFile(file)).resolves.toBe('cube(10);\n');
  });

  it('空文件报错', async () => {
    const file = { text: async () => '   \n' } as unknown as File;
    await expect(readScadFile(file)).rejects.toThrow('SCAD 文件为空');
  });
});

describe('scadBaseName', () => {
  it('去掉 .scad 扩展名（大小写不敏感，容忍首尾空格）', () => {
    expect(scadBaseName('gear.SCAD')).toBe('gear');
    expect(scadBaseName('我的模型.scad')).toBe('我的模型');
    expect(scadBaseName(' 底座.scad ')).toBe('底座');
  });

  it('非 .scad 扩展名原样保留', () => {
    expect(scadBaseName('model.txt')).toBe('model.txt');
  });

  it('只有扩展名回退到「导入的 SCAD」', () => {
    expect(scadBaseName('.scad')).toBe('导入的 SCAD');
  });
});