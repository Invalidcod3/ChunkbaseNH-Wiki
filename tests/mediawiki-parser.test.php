<?php
// Standalone contract check: requires PHP, not a booted Wiki or database.
namespace MediaWiki\Html {
    class Html {
        public static function element( $tag, $attrs, $text ) { return self::rawElement( $tag, $attrs, htmlspecialchars( $text, ENT_QUOTES ) ); }
        public static function rawElement( $tag, $attrs, $text ) {
            $html = '<' . $tag;
            foreach ( $attrs as $key => $value ) { $html .= ' ' . $key . '="' . htmlspecialchars( $value, ENT_QUOTES ) . '"'; }
            return $html . '>' . $text . '</' . $tag . '>';
        }
    }
}
namespace {
    require __DIR__ . '/../mediawiki/ChunkbaseNH/Hooks.php';
    class Output {
        public array $modules = [];
        public array $styles = [];
        public function addModuleStyles( array $styles ): void { $this->styles = $styles; }
        public function addModules( array $modules ): void { $this->modules = $modules; }
    }
    class Parser {
        public Output $output;
        public function __construct() { $this->output = new Output; }
        public function getOutput() { return $this->output; }
    }
    function check( $test, $message ) { if ( !$test ) { throw new \Exception( $message ); } }
    $wgChunkbaseNHEmbedUrl = 'http://127.0.0.1:4174/embed.html';
    $parser = new Parser;
    $result = ChunkbaseNHHooks::render( $parser, 'dim=-1', 'layer=structure', 'poi=" onmouseover="alert(1)', 'seed=9223372036854775807' );
    check( str_contains( $result[0], 'data-dim="-1"' ), 'Dimension transport' );
    check( str_contains( $result[0], 'data-seed="9223372036854775807"' ), 'Long seed preservation' );
    check( !str_contains( $result[0], ' onmouseover="' ), 'Attribute escaping' );
    check( $parser->output->modules === [ 'ext.chunkbasenh' ], 'ResourceLoader registration' );
    check( $parser->output->styles === [ 'ext.chunkbasenh.styles' ], 'Early placeholder stylesheet' );
    check( str_contains( $result[0], 'class="chunkbasenh-map"' ), 'Map height reserved before JavaScript' );
    check( str_contains( $result[0], 'data-fixed="dim,layer,poi,seed"' ), 'Explicit parameter controls hidden' );
    $defaults = ChunkbaseNHHooks::render( new Parser, 'dim=', 'layer=', 'poi=', 'zoom=', 'seed=' )[0];
    check( str_contains( $defaults, 'data-fixed=""' ), 'Defaults must not hide controls' );
    check( str_contains( $defaults, 'href="http://127.0.0.1:4174/index.html?map=1&amp;dim=0' ), 'Fallback points to standalone state URL' );
    check( !str_contains( $defaults, 'index.htmlindex.html' ), 'Fallback contains exactly one filename' );
    check( str_contains( $defaults, 'data-dim="0"' ) && str_contains( $defaults, 'data-zoom="1"' ), 'Defaults applied after presence detection' );
    $filtered = ChunkbaseNHHooks::render( new Parser, 'dim=0', 'layer=structure', 'poi=ae2陨石,村庄', 'seed=0', 'filter=true' )[0];
    check( str_contains( $filtered, 'data-filter="true"' ), 'Filter option transport' );
    check( str_contains( $filtered, 'data-editable="1"' ), 'Scoped POI filter reserves toolbar space' );
    check( str_contains( $defaults, 'data-filter="false"' ), 'Filter defaults preserve fixed controls' );
    $biome = ChunkbaseNHHooks::render( new Parser, 'layer=生物群系', 'worldgen=rwg2', 'x=1', 'z=2', 'coords=271， -311' )[0];
    foreach ( [ 'data-worldgen="rwg2"', 'data-layer="biome"', 'data-x="271"', 'data-z="-311"', 'overworldGenerator=rwg2-smooth' ] as $expected ) {
        check( str_contains( $biome, $expected ), $expected );
    }
    $wikiTemplate = file_get_contents( __DIR__ . '/../mediawiki/Template-ChunkbaseNH.wikitext' );
    foreach ( [ 'coords', 'worldgen' ] as $key ) {
        check( str_contains( $wikiTemplate, $key . '={{{' . $key . '|}}}' ), 'Template forwards ' . $key );
    }
    foreach ( [ 'dim=x', 'zoom=0', 'layer=unknown', 'url=https://example.com', 'x=30000000', 'filter=yes', 'coords=1', 'coords=0,30000000', 'worldgen=invalid' ] as $invalid ) {
        check( str_contains( ChunkbaseNHHooks::render( new Parser, $invalid )[0], 'class="error"' ), $invalid );
    }
    $wgChunkbaseNHEmbedUrl = 'javascript:alert(1)';
    check( str_contains( ChunkbaseNHHooks::render( new Parser )[0], 'class="error"' ), 'Embed source restriction' );
    echo "MediaWiki parser contract passed.\n";
}
