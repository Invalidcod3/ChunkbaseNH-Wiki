<?php

use MediaWiki\Html\Html;

class ChunkbaseNHHooks {
    public static function onParserFirstCallInit( $parser ) {
        $parser->setFunctionHook( 'chunkbasenh', [ self::class, 'render' ] );
    }

    public static function render( $parser, ...$args ) {
        global $wgChunkbaseNHEmbedUrl;
        $values = [ 'dim' => '0', 'layer' => 'structure', 'poi' => '', 'zoom' => '1', 'seed' => '0', 'x' => '0', 'z' => '0', 'filter' => 'false', 'coords' => '', 'worldgen' => '' ];
        $specified = [];
        foreach ( $args as $arg ) {
            $pair = explode( '=', $arg, 2 );
            if ( count( $pair ) !== 2 || !array_key_exists( trim( $pair[0] ), $values ) ) {
                return self::error( '不支持的 ChunkbaseNH 参数。' );
            }
            $name = trim( $pair[0] );
            $value = trim( $pair[1] );
            if ( $value !== '' ) {
                $values[$name] = $value;
                $specified[] = $name;
            }
        }
        // Validate the transport contract here; the installed environment resolves IDs and POIs.
        $values['filter'] = strtolower( $values['filter'] );
        if ( !in_array( $values['filter'], [ 'true', 'false' ], true ) ) {
            return self::error( 'filter 仅支持 true、false。' );
        }
        if ( !preg_match( '/^-?\d{1,10}$/D', $values['dim'] ) ) {
            return self::error( 'dim 必须是数字维度 ID。' );
        }
        $aliases = [ 'structures' => 'structure', 'ores' => 'ore', 'fluids' => 'fluid', 'biomes' => 'biome', '结构' => 'structure', '矿脉' => 'ore', '流体' => 'fluid', '生物群系' => 'biome' ];
        $layer = strtolower( $values['layer'] );
        $values['layer'] = $aliases[$layer] ?? $layer;
        if ( !in_array( $values['layer'], [ 'structure', 'ore', 'fluid', 'biome' ], true ) ) {
            return self::error( 'layer 仅支持 structure、ore、fluid、biome。' );
        }
        $generators = [ 'rwg' => 'rwg-alpha', 'rwg2' => 'rwg2-smooth', 'rwg2-291' => 'rwg2-smooth-291' ];
        if ( $values['worldgen'] !== '' && !isset( $generators[$values['worldgen']] ) ) {
            return self::error( 'worldgen 仅支持 rwg2-291、rwg2 或 rwg。' );
        }
        if ( $values['coords'] !== '' ) {
            $axes = preg_split( '/[,，]/u', $values['coords'] );
            if ( count( $axes ) !== 2 ) {
                return self::error( 'coords 必须为 x,z 两个整数。' );
            }
            [ $values['x'], $values['z'] ] = array_map( 'trim', $axes );
        }
        unset( $values['coords'] );
        if ( !is_numeric( $values['zoom'] ) || !is_finite( (float)$values['zoom'] ) || (float)$values['zoom'] < 0.125 || (float)$values['zoom'] > 32 ) {
            return self::error( 'zoom 必须在 0.125 到 32 倍之间。' );
        }
        if ( !preg_match( '/^[+-]?\d{1,19}$/D', $values['seed'] ) || strlen( $values['poi'] ) > 2048 ) {
            return self::error( '种子或 POI 参数格式无效。' );
        }
        foreach ( [ 'x', 'z' ] as $axis ) {
            if ( !preg_match( '/^-?\d{1,8}$/D', $values[$axis] ) || abs( (int)$values[$axis] ) > 29999000 ) {
                return self::error( '坐标超出允许范围。' );
            }
        }
        $url = parse_url( $wgChunkbaseNHEmbedUrl );
        if ( !$url || !in_array( $url['scheme'] ?? '', [ 'http', 'https' ], true ) || empty( $url['host'] ) || isset( $url['user'] ) || isset( $url['pass'] ) ) {
            return self::error( '站点尚未配置 ChunkbaseNH 嵌入地址。' );
        }
        $parser->getOutput()->addModules( [ 'ext.chunkbasenh' ] );
        $parser->getOutput()->addModuleStyles( [ 'ext.chunkbasenh.styles' ] );
        $attrs = [ 'class' => 'chunkbasenh', 'data-embed-url' => $wgChunkbaseNHEmbedUrl, 'data-fixed' => implode( ',', $specified ) ];
        foreach ( $values as $name => $value ) {
            $attrs['data-' . $name] = $value;
        }
        $base = preg_replace( '~[^/]*$~', 'index.html', preg_split( '/[?#]/', $wgChunkbaseNHEmbedUrl )[0], 1 );
        $linkValues = [ 'map' => '1' ] + $values;
        if ( $values['worldgen'] !== '' ) {
            $linkValues['overworldGenerator'] = $generators[$values['worldgen']];
        }
        unset( $linkValues['worldgen'] );
        $fullUrl = $base . '?' . http_build_query( $linkValues, '', '&', PHP_QUERY_RFC3986 );
        $link = Html::element( 'a', [ 'href' => $fullUrl, 'class' => 'chunkbasenh-fallback' ], 'ChunkbaseNH 地图需要 JavaScript；打开完整地图' );
        $editable = count( array_diff( [ 'seed', 'dim', 'layer', 'poi' ], $specified ) );
        if ( $values['filter'] === 'true' && in_array( 'poi', $specified, true ) ) {
            $editable++;
        }
        $attrs['data-editable'] = (string)$editable;
        $slots = Html::rawElement( 'div', [ 'class' => 'chunkbasenh-toolbar', 'aria-busy' => 'true' ], '' )
            . Html::rawElement( 'div', [ 'class' => 'chunkbasenh-map' ], $link )
            . Html::rawElement( 'div', [ 'class' => 'chunkbasenh-footer' ], '' )
            . Html::rawElement( 'div', [ 'class' => 'chunkbasenh-caption' ], '' );
        return [ Html::rawElement( 'div', $attrs, $slots ), 'isHTML' => true, 'noparse' => true ];
    }

    private static function error( $message ) {
        return [ Html::element( 'div', [ 'class' => 'error' ], 'ChunkbaseNH：' . $message ), 'isHTML' => true, 'noparse' => true ];
    }
}
