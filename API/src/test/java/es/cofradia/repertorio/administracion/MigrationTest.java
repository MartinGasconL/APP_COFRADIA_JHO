package es.cofradia.repertorio.administracion;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import static org.assertj.core.api.Assertions.*;

class MigrationTest {
    @Test void migrationsCreateCatalogsWithoutPersonalData() {
        var ds=new DriverManagerDataSource("jdbc:h2:mem:migration;MODE=MySQL;DB_CLOSE_DELAY=-1","sa","");
        new ResourceDatabasePopulator(new ClassPathResource("db/migration/V13__material_y_socios.sql"),new ClassPathResource("db/migration/V14__catalogo_articulos.sql"),new ClassPathResource("db/migration/V15__catalogos_configuracion.sql")).execute(ds);
        var db=new JdbcTemplate(ds);
        assertThat(db.queryForObject("select count(*) from articulos",Integer.class)).isEqualTo(10);
        assertThat(db.queryForObject("select count(*) from articulos where requiere_fianza=true",Integer.class)).isZero();
        assertThat(db.queryForObject("select count(*) from materiales",Integer.class)).isZero();
        assertThat(db.queryForObject("select count(*) from socios",Integer.class)).isZero();
        assertThat(db.queryForObject("select count(*) from catalogo_opciones where categoria='instrumentos'",Integer.class)).isEqualTo(4);
        db.update("insert into materiales(identificador,articulo_id,grupo_edad) select 'X1',id,'Adulto' from articulos where nombre='Tambor'");
        assertThatThrownBy(()->db.update("insert into materiales(identificador,articulo_id,grupo_edad) select identificador,articulo_id,grupo_edad from materiales where identificador='X1'")).isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    }
}
