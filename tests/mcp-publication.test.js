import {expect} from 'chai';
import fs from 'fs';

const read = (file) =>
  JSON.parse(fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'));

describe('mcp publication', () => {
  const pkg = read('package.json');
  const server = read('server.json');

  it('server.json names this package at this version', () => {
    expect(server.version).to.equal(pkg.version);
    expect(server.packages).to.have.length(1);
    expect(server.packages[0]).to.include(
        {registryType: 'npm', identifier: pkg.name, version: pkg.version});
  });

  it('package.json carries the registry name, which proves ownership', () => {
    expect(pkg.mcpName).to.equal(server.name);
    expect(server.name).to.match(/^io\.github\.spynejs\/[a-zA-Z0-9._-]+$/);
  });

  it('server.json starts the server as the README does', () => {
    expect(server.packages[0].transport).to.deep.equal({type: 'stdio'});
    expect(server.packages[0].packageArguments).to.deep.equal(
        [{type: 'positional', value: 'mcp'}]);
  });

  it('keeps the description inside the registry limit', () => {
    expect(server.description.length).to.be.within(1, 100);
  });
});
